import type { DatabaseSync } from 'node:sqlite'
import { AccountError, accountStore } from './accounts.ts'
import { BankError, preview } from '../../banking/src/csv.ts'
import { changed, eligible, signed, type BankAccount, type Row, type Details } from '../../shared/src/banking.ts'
import type { BankReader } from '../../persistence/src/banking.ts'

export function bankReader(
  db: DatabaseSync,
  user: string,
  org: string,
  environment: string | null = null
): BankReader {
  const {
    business: { currency },
  } = accountStore(db).access(user, org)
  const exponent = Number(
    db.prepare('SELECT currency_exponent e FROM organization_settings WHERE organization_id=?').get(org)?.e
  )
  function accounts() {
    return db
      .prepare(
        `SELECT a.id,a.name,a.currency,m.id mapping,m.account_id ledger,a.connection_id connection,c.status,
 c.error_code IS NOT NULL failed,(SELECT max(imported_at) FROM import_batches b WHERE b.connection_id=c.id AND b.status='complete') last,
 (SELECT count(*) FROM bank_transactions t WHERE t.organization_id=a.organization_id AND t.bank_account_id=a.id AND t.review_state='unreviewed') count
 FROM bank_accounts a LEFT JOIN bank_connections c ON c.id=a.connection_id
 LEFT JOIN bank_mappings m ON m.bank_account_id=a.id AND m.retired_at IS NULL
 WHERE a.organization_id=? ORDER BY a.name`
      )
      .all(org) as BankAccount[]
  }
  function rows() {
    const data = db
      .prepare(
        `SELECT t.id,t.bank_account_id account,t.review_state state,t.exclusion_reason reason,
 EXISTS(SELECT 1 FROM audit_events e WHERE e.organization_id=t.organization_id AND e.subject_kind='bank_transaction' AND e.subject_id=t.id AND e.action IN ('bank.categorize','bank.transfer')) priorPosting,
 v.revision,v.transaction_date date,v.description,v.payee,cast(v.amount_minor AS TEXT) amount,v.source_status status,
 CASE b.source_kind WHEN 'csv' THEN 'CSV' ELSE c.provider END source,b.id batch,b.source_kind kind,
 m.id mapping,l.id line,l.entry_id entry,x.evidence_revision linked,
 (SELECT id FROM audit_events WHERE organization_id=t.organization_id AND subject_kind='bank_transaction' AND subject_id=t.id ORDER BY rowid DESC LIMIT 1) event,
 (SELECT group_concat(a.name,', ') FROM journal_lines j JOIN ledger_accounts a ON j.account_id=a.id
 WHERE j.entry_id=l.entry_id AND j.id<>l.id AND t.review_state='posted') category
 FROM bank_transactions t JOIN bank_transaction_versions v ON v.organization_id=t.organization_id AND v.transaction_id=t.id
 AND v.revision=(SELECT max(revision) FROM bank_transaction_versions WHERE organization_id=t.organization_id AND transaction_id=t.id)
 JOIN import_batches b ON b.id=v.batch_id LEFT JOIN bank_connections c ON c.id=b.connection_id
 LEFT JOIN bank_mappings m ON m.bank_account_id=t.bank_account_id AND m.retired_at IS NULL
 LEFT JOIN bank_transaction_matches x ON x.organization_id=t.organization_id AND x.transaction_id=t.id AND x.retired_at IS NULL
 LEFT JOIN journal_lines l ON l.id=x.journal_line_id
 WHERE t.organization_id=? AND t.review_state<>'superseded' ORDER BY date DESC,t.id`
      )
      .all(org) as (Omit<Row, 'duplicates'> & { batch: string; kind: string })[]
    const dismissed = new Set(
      db
        .prepare("SELECT changes FROM audit_events WHERE organization_id=? AND action='bank.distinct'")
        .all(org)
        .map((x) => x.changes)
    )
    const groups = new Map<string, typeof data>()
    for (const r of data) {
      const key = JSON.stringify([r.account, r.date, r.amount])
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key)!.push(r)
    }
    // Only expand duplicate candidates for displayed rows, not every pair in a large file.
    return data.map(({ batch, kind, ...r }) => ({
      ...r,
      get duplicates() {
        return groups
          .get(JSON.stringify([r.account, r.date, r.amount]))!
          .filter((d) => d.batch !== batch && (kind === 'csv' || d.kind === 'csv') && !dismissed.has(pair(r, d)))
          .map((d) => d.id)
      },
    }))
  }
  return {
    inspect: (file, m) => preview(file, m, currency, exponent),
    list({ account, status = 'unreviewed', text = '', from, to, min, max, page = 1 }) {
      const lo = min ? signed(min, exponent) : undefined,
        hi = max ? signed(max, exponent) : undefined
      if (
        lo === null ||
        hi === null ||
        (lo !== undefined && hi !== undefined && lo > hi) ||
        (from && to && from > to)
      )
        throw new BankError('Check date and amount ranges.')
      const all = rows()
      const items = all.filter(
        (r) =>
          (!account || r.account === account) &&
          (status === 'discrepancies' ? changed(r) : status === 'all' || status === r.state) &&
          (!from || r.date >= from) &&
          (!to || r.date <= to) &&
          (lo === undefined || BigInt(r.amount) >= lo) &&
          (hi === undefined || BigInt(r.amount) <= hi) &&
          [r.description, r.payee ?? ''].some((s) => s.toLowerCase().includes(text.toLowerCase()))
      )
      const pendingFeeds = db
        .prepare(
          `SELECT c.id,c.provider,c.error_code IS NOT NULL failed FROM bank_connections c WHERE c.organization_id=? AND c.status='connected' AND NOT EXISTS(SELECT 1 FROM bank_accounts WHERE connection_id=c.id)`
        )
        .all(org) as { id: string; provider: string; failed: number }[]
      return {
        pendingFeeds,
        environment,
        accounts: accounts(),
        items: items.slice((page - 1) * 50, page * 50),
        imports: all.length,
        total: items.length,
        configured: !!environment,
        exponent,
      }
    },
    details(id) {
      const all = rows(),
        item = all.find((r) => r.id === id)
      if (!item) throw new AccountError('Import not found.', 404)
      const history = db
        .prepare(
          `SELECT revision,transaction_date date,description,payee,cast(amount_minor AS TEXT) amount,source_status status
 FROM bank_transaction_versions WHERE organization_id=? AND (transaction_id=? OR transaction_id IN
 (SELECT json_extract(changes,'$.pending') FROM audit_events WHERE organization_id=? AND subject_id=? AND action='bank.settled'))
 ORDER BY rowid`
        )
        .all(org, id, org, id) as Details['history']
      const events = db
        .prepare(
          `SELECT coalesce(u.name,e.system_identity) actor,e.occurred_at time,e.action,e.reason,l.id line,l.entry_id entry
 FROM audit_events e LEFT JOIN user u ON u.id=e.actor_id LEFT JOIN journal_lines l ON l.organization_id=e.organization_id AND l.id=json_extract(e.changes,'$.line') WHERE e.organization_id=? AND e.subject_kind='bank_transaction' AND e.subject_id=? ORDER BY e.rowid`
        )
        .all(org, id) as Details['events']
      const amount = BigInt(item.amount)
      const matches = eligible(item)
        ? (db
            .prepare(
              `SELECT l.id,e.effective_date date,e.description FROM journal_lines l
 JOIN journal_entries e ON e.id=l.entry_id JOIN bank_mappings m ON m.account_id=l.account_id
 WHERE l.organization_id=? AND m.id=? AND l.amount_minor=? AND l.side=? AND e.currency=? AND e.origin_kind<>'reversal'
 AND NOT EXISTS(SELECT 1 FROM journal_corrections WHERE original_entry_id=e.id)
 AND NOT EXISTS(SELECT 1 FROM bank_transaction_matches WHERE organization_id=l.organization_id AND journal_line_id=l.id AND retired_at IS NULL)`
            )
            .all(
              org,
              item.mapping,
              amount < 0n ? -amount : amount,
              amount < 0n ? 'credit' : 'debit',
              currency
            ) as Details['matches'])
        : []
      const candidates = new Set(item.duplicates)
      return {
        item,
        history,
        events,
        matches,
        duplicates: all.filter((d) => candidates.has(d.id)),
        transfers: eligible(item)
          ? all.filter((r) => eligible(r) && r.account !== item.account && BigInt(r.amount) === -amount)
          : [],
      }
    },
  }
}
export function pair(a: Pick<Row, 'id' | 'revision'>, b: Pick<Row, 'id' | 'revision'>) {
  return JSON.stringify([a.id + ':' + a.revision, b.id + ':' + b.revision].sort())
}
