import { randomUUIDv7 as uuid, createHash } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { AccountError, accountStore } from './accounts.ts'
import { bankReader, pair } from './bank-read.ts'
import { BankError } from '../../banking/src/csv.ts'
import { eligible, type Target, type Row, type Evidence } from '../../shared/src/banking.ts'
import type { Review, Command } from '../../shared/src/bank-api.ts'
import { bankPosting } from '../../accounting/src/bank-posting.ts'
import { JournalError } from '../../accounting/src/journal.ts'

export const digest = (s: string) => createHash('sha256').update(s).digest('hex')
export function atomic<T>(db: DatabaseSync, fn: () => T) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = fn()
    db.exec('COMMIT')
    return result
  } finally {
    if (db.isTransaction) db.exec('ROLLBACK')
  }
}
export function version(
  db: DatabaseSync,
  org: string,
  batch: string,
  id: string,
  revision: number,
  e: Evidence,
  currency: string
) {
  db.prepare(
    `INSERT INTO bank_transaction_versions(id,organization_id,transaction_id,revision,batch_id,transaction_date,amount_minor,currency,payee,description,source_status)
 VALUES(?,?,?,?,?,?,?,?,?,?,?)`
  ).run(uuid(), org, id, revision, batch, e.date, BigInt(e.amount), currency, e.payee, e.description, e.status)
}
export function bankWriter(db: DatabaseSync, user: string, org: string) {
  function access() {
    const { writable, business } = accountStore(db).access(user, org)
    if (!writable) throw new AccountError('Read-only access.', 403)
    return business.currency
  }
  function audit(subject: string, id: string, action: string, changes: string, reason: string | null = null) {
    db.prepare(
      `INSERT INTO audit_events(id,organization_id,actor_id,occurred_at,subject_kind,subject_id,action,changes,reason,correlation_id)
 VALUES(?,?,?,?,?,?,?,?,?,?)`
    ).run(uuid(), org, user, new Date().toISOString(), subject, id, 'bank.' + action, changes, reason, uuid())
  }
  function once(key: string, body: unknown, fn: () => string) {
    const hash = digest(JSON.stringify(body))
    const saved = db
      .prepare(
        "SELECT request_digest,result_id FROM idempotency_keys WHERE organization_id=? AND operation='bank' AND client_key=?"
      )
      .get(org, key)
    if (saved) {
      if (saved.request_digest !== hash) throw new BankError('Request key already used.')
      return String(saved.result_id)
    }
    const id = fn()
    db.prepare(
      `INSERT INTO idempotency_keys(id,organization_id,operation,client_key,request_digest,result_kind,result_id,committed_at)
 VALUES(?,?,'bank',?,?,'bank',?,?)`
    ).run(uuid(), org, key, hash, id, new Date().toISOString())
    return id
  }
  function save(c: Extract<Command, { action: 'create' | 'map' | 'import' }>) {
    return atomic(db, () => {
      const currency = access(),
        now = new Date().toISOString()
      if (c.action === 'create')
        return once(c.key, c, () => {
          const id = uuid()
          db.prepare('INSERT INTO bank_accounts(id,organization_id,name,currency) VALUES(?,?,?,?)').run(
            id,
            org,
            c.name,
            currency
          )
          audit('bank_account', id, 'create', '{}')
          return id
        })
      if (!db.prepare('SELECT 1 FROM bank_accounts WHERE organization_id=? AND id=?').get(org, c.account))
        throw new BankError('Choose a bank account in these books.')
      if (c.action === 'map')
        return once(c.key, c, () => {
          if (
            !db
              .prepare(
                "SELECT 1 FROM ledger_accounts WHERE organization_id=? AND id=? AND active=1 AND type='asset'"
              )
              .get(org, c.ledger)
          )
            throw new BankError('Choose an active asset account.')
          const current = db
            .prepare('SELECT id FROM bank_mappings WHERE bank_account_id=? AND retired_at IS NULL')
            .get(c.account)
          if ((current?.id ?? null) !== c.previous) throw new BankError('Mapping changed. Refresh first.')
          db.prepare('UPDATE bank_mappings SET retired_at=? WHERE id=?').run(now, c.previous)
          const id = uuid()
          db.prepare(
            'INSERT INTO bank_mappings(id,organization_id,bank_account_id,account_id,mapped_at) VALUES(?,?,?,?,?)'
          ).run(id, org, c.account, c.ledger, now)
          audit('bank_account', c.account, 'map', JSON.stringify({ previous: c.previous, id }))
          return id
        })
      const hash = digest(c.file)
      const old = db
        .prepare('SELECT id FROM import_batches WHERE bank_account_id=? AND file_digest=?')
        .get(c.account, hash)
      if (old) return String(old.id)
      const rows = bankReader(db, user, org).inspect(c.file, c.mapping)
      if (rows.some((r) => r.error)) throw new BankError('Resolve row errors before importing.')
      const batch = uuid()
      db.prepare(
        `INSERT INTO import_batches(id,organization_id,source_kind,status,imported_at,bank_account_id,file_digest,column_mapping)
 VALUES(?,?,'csv','complete',?,?,?,?)`
      ).run(batch, org, now, c.account, hash, JSON.stringify(c.mapping))
      for (const row of rows) {
        const id = uuid()
        db.prepare(
          "INSERT INTO bank_transactions(id,organization_id,bank_account_id,review_state) VALUES(?,?,?,'unreviewed')"
        ).run(id, org, c.account)
        db.prepare(
          'INSERT INTO csv_rows(id,organization_id,batch_id,bank_account_id,row_position,external_id,transaction_id) VALUES(?,?,?,?,?,?,?)'
        ).run(uuid(), org, batch, c.account, row.position, row.external, id)
        version(db, org, batch, id, 1, row, currency)
      }
      audit('import_batch', batch, 'import', JSON.stringify({ count: rows.length }))
      return batch
    })
  }
  function decide(t: Target, d: Review['decision'], currency: string) {
    const reader = bankReader(db, user, org)
    const current = (target: Target) => {
      const data = reader.details(target.id)
      if (
        data.item.mapping !== target.mapping ||
        data.item.revision !== target.revision ||
        data.item.event !== target.event
      )
        throw new BankError('Item changed. Refresh first.')
      return data
    }
    const { item: r, matches, transfers } = current(t)
    const now = new Date().toISOString()
    function update(row: Row, state: string, line: string | null = null, reason: string | null = null) {
      db.prepare(
        'UPDATE bank_transactions SET review_state=?,exclusion_reason=? WHERE organization_id=? AND id=?'
      ).run(state, state === 'excluded' ? reason : null, org, row.id)
      audit(
        'bank_transaction',
        row.id,
        d.kind,
        JSON.stringify({ from: row.state, to: state, line, revision: row.revision }),
        reason
      )
    }
    if (d.kind === 'distinct') {
      const other = current(d.other).item
      if (!r.duplicates.includes(other.id)) throw new BankError('No longer a duplicate candidate.')
      audit('bank_transaction', r.id, 'distinct', pair(r, other))
      return
    }
    if (d.kind === 'retire' && r.line) {
      if (
        db
          .prepare(
            'SELECT 1 FROM cleared_lines WHERE journal_line_id=? UNION ALL SELECT 1 FROM reconciliation_openings WHERE journal_line_id=?'
          )
          .get(r.line, r.line)
      )
        throw new BankError('Reconciled links cannot be retired.')
      db.prepare(
        'UPDATE bank_transaction_matches SET retired_at=?,retirement_reason=? WHERE transaction_id=? AND retired_at IS NULL'
      ).run(now, d.reason, r.id)
      return update(r, 'unreviewed', r.line, d.reason)
    }
    if (d.kind === 'restore' && r.state === 'excluded' && !r.line) return update(r, 'unreviewed')
    if (r.state !== 'unreviewed' || r.line) throw new BankError('Only unreviewed items are eligible.')
    if (d.kind === 'exclude') return update(r, 'excluded', null, d.reason)
    if (!eligible(r)) throw new BankError('Map the bank account and select a settled, nonzero item.')
    const ledger = (row: Row) =>
      String(
        db
          .prepare('SELECT account_id FROM bank_mappings WHERE id=? AND organization_id=? AND retired_at IS NULL')
          .get(row.mapping, org)?.account_id
      )
    function link(row: Row, line: string, state: string) {
      db.prepare(
        `INSERT INTO bank_transaction_matches(id,organization_id,transaction_id,evidence_revision,bank_account_id,account_id,mapping_id,journal_line_id,confirmed_by,confirmed_at)
 VALUES(?,?,?,?,?,?,?,?,?,?)`
      ).run(uuid(), org, row.id, row.revision, row.account, ledger(row), row.mapping, line, user, now)
      update(row, state, line)
    }
    if (d.kind === 'match') {
      if (!matches.some((m) => m.id === d.line)) throw new BankError('Choose an available exact match.')
      return link(r, d.line, 'matched')
    }
    if (d.kind !== 'categorize' && d.kind !== 'transfer') throw new BankError('Invalid review action.')
    if (r.priorPosting) throw new BankError('This import already created a posting. Match the existing entry.')
    const other = d.kind === 'transfer' ? current(d.other).item : null
    if (other && other.priorPosting) throw new BankError('Transfer side already posted.')
    if (other && !transfers.some((a) => a.id === other.id))
      throw new BankError('Choose an opposite transfer side.')
    const lock = db.prepare('SELECT locked_through FROM organization_settings WHERE organization_id=?')
      .get(org)?.locked_through as string | null
    const posting = bankPosting(r, other, ledger(r), d.kind === 'categorize' ? d.category : ledger(other!),
      accountStore(db).read(user, org).accounts, lock)
    const { date } = posting
    const entry = uuid()
    const lines = posting.lines.map(line => ({ ...line, id: uuid() }))
    lines.forEach((line, i) =>
      db
        .prepare(
          'INSERT INTO journal_lines(id,organization_id,entry_id,account_id,position,side,amount_minor) VALUES(?,?,?,?,?,?,?)'
        )
        .run(line.id, org, entry, line.accountId, i + 1, line.side, BigInt(line.amountMinor))
    )
    db.prepare(
      'INSERT INTO journal_entries(id,organization_id,effective_date,description,currency,origin_kind,posted_at,actor_id) VALUES(?,?,?,?,?,?,?,?)'
    ).run(entry, org, date, r.description, currency, other ? 'transfer' : 'bank', now, user)
    audit('journal_entry', entry, d.kind, JSON.stringify({ import: r.id, other: other?.id }))
    link(r, lines[0].id, 'posted')
    if (other) link(other, lines[1].id, 'posted')
  }
  function review(c: Review) {
    access()
    if (c.items.length > 1 && !['categorize', 'exclude'].includes(c.decision.kind))
      throw new BankError('Unsupported bulk action.')
    return c.items.map((t) => {
      try {
        atomic(db, () => {
          const currency = access()
          once(c.key + ':' + t.id, [t, c.decision], () => {
            decide(t, c.decision, currency)
            return t.id
          })
        })
        return { id: t.id, error: null }
      } catch (e) {
        if (e instanceof BankError || e instanceof JournalError || e instanceof AccountError) return { id: t.id, error: e.message }
        throw e
      }
    })
  }
  return { access, audit, save, review }
}
