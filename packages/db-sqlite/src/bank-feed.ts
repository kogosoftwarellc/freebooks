import { randomUUIDv7 as uuid } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { Sync, Connection } from '../../persistence/src/banking.ts'
import type { Evidence } from '../../shared/src/banking.ts'
import { BankError } from '../../banking/src/csv.ts'
import { atomic, bankWriter, version } from './bank-write.ts'

export function feedStore(db: DatabaseSync, user: string, org: string, provider: string) {
  const { access, audit } = bankWriter(db, user, org)
  function get(id: string) {
    access()
    const row = db
      .prepare(
        `SELECT id,encrypted_credential_ref credential,committed_cursor cursor FROM bank_connections WHERE organization_id=? AND id=? AND provider=? AND status='connected'`
      )
      .get(org, id, provider)
    if (!row) throw new BankError('Choose a connected account in the configured environment.')
    return row as Connection
  }
  function connect(id: string, external: string, credential: string) {
    atomic(db, () => {
      access()
      db.prepare(
        "INSERT INTO bank_connections(id,organization_id,provider,external_connection_id,encrypted_credential_ref,status) VALUES(?,?,?,?,?,'connected')"
      ).run(id, org, provider, external, credential)
      audit('bank_connection', id, 'connect', '{}')
    })
  }
  function disconnect(id: string) {
    atomic(db, () => {
      get(id)
      db.prepare(
        "UPDATE bank_connections SET status='disconnected',encrypted_credential_ref=NULL,error_code=NULL WHERE id=?"
      ).run(id)
      audit('bank_connection', id, 'disconnect', '{}')
    })
  }
  function commit(c: Connection, page: Sync) {
    atomic(db, () => {
      const currency = access()
      if (get(c.id).cursor !== c.cursor) throw new BankError('Sync already advanced. Refresh.')
      const batch = uuid()
      db.prepare(
        `INSERT INTO import_batches(id,organization_id,source_kind,status,imported_at,connection_id,cursor_start,cursor_end)
 VALUES(?,?,'provider','complete',?,?,?,?)`
      ).run(batch, org, new Date().toISOString(), c.id, c.cursor, page.cursor)
      for (const a of page.accounts) {
        if (a.currency !== currency) throw new BankError('Bank currency mismatch.')
        db.prepare(
          `INSERT INTO bank_accounts(id,organization_id,connection_id,external_account_id,name,currency) VALUES(?,?,?,?,?,?)
 ON CONFLICT(organization_id,connection_id,external_account_id) DO UPDATE SET name=excluded.name`
        ).run(uuid(), org, c.id, a.id, a.name, currency)
      }
      function find(external: string) {
        return db
          .prepare(
            `SELECT p.transaction_id id,p.bank_account_id account,v.revision,v.transaction_date date,v.description,
 v.payee,cast(v.amount_minor AS TEXT) amount,v.source_status status FROM provider_transactions p JOIN bank_transaction_versions v
 ON v.transaction_id=p.transaction_id WHERE p.organization_id=? AND p.connection_id=? AND p.provider_transaction_id=? ORDER BY revision DESC LIMIT 1`
          )
          .get(org, c.id, external) as (Evidence & { id: string; account: string; revision: number }) | undefined
      }
      for (const e of page.changes) {
        const account = db
          .prepare(
            'SELECT id FROM bank_accounts WHERE organization_id=? AND connection_id=? AND external_account_id=?'
          )
          .get(org, c.id, e.account)?.id
        const old = find(e.id)
        if (!account || e.currency !== currency || (old && old.account !== account))
          throw new BankError('Check bank account identity and currency.')
        const id = old?.id ?? uuid()
        if (!old) {
          db.prepare(
            "INSERT INTO bank_transactions(id,organization_id,bank_account_id,review_state) VALUES(?,?,?,'unreviewed')"
          ).run(id, org, account)
          db.prepare(
            'INSERT INTO provider_transactions(id,organization_id,transaction_id,bank_account_id,connection_id,provider_transaction_id) VALUES(?,?,?,?,?,?)'
          ).run(uuid(), org, id, account, c.id, e.id)
        }
        if (
          !old ||
          old.amount !== e.amount ||
          old.date !== e.date ||
          old.status !== e.status ||
          old.description !== e.description ||
          old.payee !== e.payee
        )
          version(db, org, batch, id, (old?.revision ?? 0) + 1, e, currency)
      }
      for (const e of page.changes) {
        if (!e.pending || e.status !== 'settled') continue
        const prev = find(e.pending),
          current = find(e.id)
        if (
          prev &&
          current &&
          prev.id !== current.id &&
          prev.account === current.account &&
          ['pending', 'removed'].includes(prev.status)
        ) {
          const updated = db
            .prepare(
              `UPDATE bank_transactions SET review_state='superseded' WHERE id=? AND review_state='unreviewed'
 AND EXISTS(SELECT 1 FROM bank_transaction_versions WHERE transaction_id=? AND source_status='pending')`
            )
            .run(prev.id, prev.id)
          if (updated.changes)
            audit('bank_transaction', current.id, 'settled', JSON.stringify({ pending: prev.id }))
        }
      }
      for (const external of page.removed) {
        const old = find(external)
        if (old && old.status !== 'removed')
          version(db, org, batch, old.id, old.revision + 1, { ...old, status: 'removed' }, currency)
      }
      db.prepare('UPDATE bank_connections SET committed_cursor=?,error_code=NULL WHERE id=?').run(
        page.cursor,
        c.id
      )
      audit('import_batch', batch, 'sync', JSON.stringify({ connection: c.id }))
    })
  }
  return {
    get,
    connect,
    disconnect,
    commit,
    exponent: () =>
      Number(
        db.prepare('SELECT currency_exponent e FROM organization_settings WHERE organization_id=?').get(org)?.e
      ),
    failed: (id: string) =>
      db
        .prepare(
          "UPDATE bank_connections SET error_code='sync_failed' WHERE organization_id=? AND id=? AND status='connected'"
        )
        .run(org, id),
  }
}
