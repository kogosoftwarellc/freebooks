import { createHash, randomUUIDv7 } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { JournalError, reverse, validatePosting } from '../../accounting/src/journal.ts'
import type { Draft, Entry, Journal, JournalCommand, Line, Receipt } from '../../shared/src/journal.ts'
import { AccountError, accountStore } from './accounts.ts'

export function journalStore(db: DatabaseSync) {
  const { access } = accountStore(db)

  function settings(org: string) {
    return db.prepare(`SELECT currency_exponent AS exponent, locked_through AS lockedThrough
      FROM organization_settings WHERE organization_id=?`).get(org) as Pick<Journal, 'exponent' | 'lockedThrough'>
  }

  function lines(org: string, entry: string) {
    return db.prepare(`SELECT account_id AS accountId, side, CAST(amount_minor AS TEXT) AS amountMinor
      FROM journal_lines WHERE organization_id=? AND entry_id=? ORDER BY position`).all(org, entry) as Line[]
  }

  function read(user: string, org: string): Journal {
    access(user, org)
    const rows = db.prepare(`SELECT e.id, e.description, e.effective_date AS date,
      e.origin_kind AS kind, e.posted_at AS postedAt, u.name AS actor,
      source.original_entry_id AS originalId, source.reason AS reason,
      correction.reversal_entry_id AS reversalId, correction.replacement_entry_id AS replacementId,
      correction.reason AS correctionReason
      FROM journal_entries e JOIN user u ON u.id=e.actor_id
      LEFT JOIN journal_corrections source ON source.organization_id=e.organization_id
        AND e.id IN (source.reversal_entry_id,source.replacement_entry_id)
      LEFT JOIN journal_corrections correction ON correction.organization_id=e.organization_id
        AND correction.original_entry_id=e.id
      WHERE e.organization_id=? ORDER BY e.effective_date DESC,e.posted_at DESC,e.rowid DESC`)
      .all(org) as Omit<Entry,'lines'>[]
    return { ...settings(org), entries: rows.map(row => ({ ...row, lines: lines(org,row.id) })) }
  }

  function write(user: string, org: string, command: JournalCommand): Receipt {
    db.exec('BEGIN IMMEDIATE')
    try {
      const { writable, business } = access(user, org)
      if (!writable) throw new AccountError('Read-only access.', 403)
      const digest = createHash('sha256').update(JSON.stringify(command, (_key, value) =>
        value && typeof value === 'object' && !Array.isArray(value)
          ? Object.fromEntries(Object.entries(value).sort(([a],[b]) => a.localeCompare(b))) : value
      )).digest('hex')
      const replay = db.prepare(`SELECT k.request_digest, k.result_id AS entryId, c.replacement_entry_id AS replacementId
        FROM idempotency_keys k LEFT JOIN journal_corrections c
        ON c.organization_id=k.organization_id AND c.reversal_entry_id=k.result_id
        WHERE k.organization_id=? AND k.operation='journal' AND k.client_key=?`).get(org, command.key)
      if (replay) {
        if (digest !== replay.request_digest) throw new AccountError('This submission key was already used for different details.')
        return { entryId: String(replay.entryId), replacementId: replay.replacementId as string | null }
      }
      if (command.currency !== business.currency) throw new JournalError('Currency must match the organization.')
      const { lockedThrough } = settings(org)
      if (lockedThrough && command.date <= lockedThrough) throw new JournalError('Choose an effective date after ' + lockedThrough + '.')
      const active = new Set(db.prepare('SELECT id FROM ledger_accounts WHERE organization_id=? AND active=1')
        .all(org).map(row => String(row.id)))
      const now = new Date().toISOString()
      const correlation = randomUUIDv7()
      const insertLine = db.prepare(`INSERT INTO journal_lines
        (id,organization_id,entry_id,account_id,position,side,amount_minor) VALUES (?,?,?,?,?,?,?)`)
      function post(entry: Draft, kind: string) {
        validatePosting(entry, active)
        const id = randomUUIDv7()
        entry.lines.forEach((line, i) => insertLine.run(randomUUIDv7(), org, id, line.accountId,
          i + 1, line.side, BigInt(line.amountMinor)))
        db.prepare(`INSERT INTO journal_entries
          (id,organization_id,effective_date,description,currency,origin_kind,posted_at,actor_id)
          VALUES (?,?,?,?,?,?,?,?)`).run(id, org, command.date, entry.description, command.currency, kind, now, user)
        const correction = command.action === 'correct' ? command : null
        db.prepare(`INSERT INTO audit_events
          (id,organization_id,actor_id,occurred_at,action,subject_kind,subject_id,reason,related_ids,correlation_id)
          VALUES (?,?,?,?,?,'journal_entry',?,?,?,?)`).run(randomUUIDv7(), org, user, now, 'journal.' + kind,
            id, correction?.reason ?? null, correction ? JSON.stringify([correction.originalId]) : null, correlation)
        return id
      }

      let entryId: string
      let replacementId: string | null = null
      if (command.action === 'post') {
        entryId = post(command.entry, 'manual')
      } else {
        const { originalId, reason } = command
        const original = db.prepare(`SELECT origin_kind, effective_date FROM journal_entries
          WHERE organization_id=? AND id=?`).get(org, originalId)
        if (!original) throw new AccountError('Entry not found.', 404)
        if (!['manual','replacement'].includes(String(original.origin_kind))) {
          throw new JournalError('Use the workflow that created this entry.')
        }
        if (db.prepare('SELECT 1 FROM journal_corrections WHERE organization_id=? AND original_entry_id=?').get(org, originalId)) {
          throw new AccountError('This entry was already reversed.')
        }
        if (command.date < String(original.effective_date)) throw new JournalError('Choose a date on or after the original entry.')
        const blocked = db.prepare(`SELECT 1 FROM journal_lines l
          JOIN ledger_accounts a ON a.id=l.account_id
          WHERE l.organization_id=? AND l.entry_id=? AND (
            NOT a.active OR EXISTS (SELECT 1 FROM bank_transaction_matches WHERE journal_line_id=l.id AND retired_at IS NULL)
            OR EXISTS (SELECT 1 FROM cleared_lines WHERE journal_line_id=l.id)
            OR EXISTS (SELECT 1 FROM reconciliation_openings WHERE journal_line_id=l.id)
          )`).get(org, originalId)
        if (blocked) throw new JournalError('Corrections involving inactive, matched or reconciled accounts are unavailable.')
        entryId = post(reverse(lines(org, originalId), reason), 'reversal')
        if (command.replacement) replacementId = post(command.replacement, 'replacement')
        db.prepare(`INSERT INTO journal_corrections
          (id,organization_id,original_entry_id,reversal_entry_id,replacement_entry_id,reason,actor_id)
          VALUES (?,?,?,?,?,?,?)`).run(randomUUIDv7(), org, originalId, entryId, replacementId, reason, user)
      }
      db.prepare(`INSERT INTO idempotency_keys
        (id,organization_id,operation,client_key,request_digest,result_kind,result_id,committed_at)
        VALUES (?,?,'journal',?,?,'journal_entry',?,?)`).run(randomUUIDv7(),org,command.key,digest,entryId,now)
      db.exec('COMMIT')
      return { entryId, replacementId }
    } finally {
      if (db.isTransaction) db.exec('ROLLBACK')
    }
  }
  return { read, write }
}
