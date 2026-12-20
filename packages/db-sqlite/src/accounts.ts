import { randomUUIDv7 } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { AccountCommand, Books, Business, LedgerAccount } from '../../shared/src/accounts.ts'

export class AccountError extends Error {
  status: number
  constructor(message: string, status = 409) {
    super(message)
    this.status = status
  }
}

export function accountStore(db: DatabaseSync) {
  function access(user: string, org: string) {
    const member = db.prepare(`SELECT m.role, o.business_name AS name, s.currency, s.timezone,
      s.fiscal_start_month AS month, s.basis FROM organization_members m
      JOIN organizations o ON o.id=m.organization_id
      JOIN organization_settings s ON s.organization_id=o.id
      WHERE m.user_id=? AND m.organization_id=? AND m.revoked_at IS NULL AND o.setup_stage='ready'`).get(user, org)
    if (!member) throw new AccountError('Access denied.', 403)
    const { role, ...business } = member
    return { writable: role === 'owner' || role === 'bookkeeper', business: business as Business }
  }

  function accounts(org: string): LedgerAccount[] {
    return db.prepare(`SELECT a.id,a.code,a.name,a.type,a.parent_account_id AS parentId,a.active,
      EXISTS (SELECT 1 FROM account_roles r WHERE r.organization_id=a.organization_id AND r.account_id=a.id) AS starter,
      EXISTS (SELECT 1 FROM journal_lines l WHERE l.organization_id=a.organization_id AND l.account_id=a.id) AS posted
      FROM ledger_accounts a WHERE a.organization_id=? ORDER BY code`).all(org)
      .map(row => ({ ...row, active: !!row.active, starter: !!row.starter, posted: !!row.posted })) as LedgerAccount[]
  }

  function read(user: string, org: string): Books {
    const permission = access(user, org)
    const activity = db.prepare(`SELECT action, occurred_at AS date,
      coalesce(json_extract(changes,'$.after.name'),json_extract(changes,'$.before.name'),'') AS label
      FROM audit_events WHERE organization_id=? AND subject_kind IN ('ledger_account','organization')
      ORDER BY occurred_at DESC, rowid DESC LIMIT 6`).all(org) as Books['activity']
    return { id: org, ...permission, accounts: accounts(org), activity }
  }

  function write(user: string, org: string, command: AccountCommand) {
    db.exec('BEGIN IMMEDIATE')
    try {
      if (!access(user, org).writable) throw new AccountError('Read-only access.', 403)
      const all = new Map(accounts(org).map(item => [item.id, item]))
      const id = command.action === 'create' ? randomUUIDv7() : command.id
      const before = all.get(id)
      if (command.action !== 'create' && !before) throw new AccountError('Account not found.', 404)
      if ('fields' in command) {
        const { code, name, type, parentId } = command.fields
        if (before && (before.starter || before.posted) && type !== before.type) {
          throw new AccountError('Starter and posted account types are locked.')
        }
        if ([...all.values()].some(a => a.id !== id && a.code === code)) {
          throw new AccountError('This account code is already in use.')
        }
        const seen = new Set([id])
        let ancestor = parentId
        while (ancestor) {
          if (seen.has(ancestor)) throw new AccountError('This parent would create a cycle.')
          const parent = all.get(ancestor)
          if (!parent) throw new AccountError('Parent account not found.', 404)
          seen.add(ancestor)
          ancestor = parent.parentId
        }
        if (command.action === 'create') {
          db.prepare('INSERT INTO ledger_accounts(code,name,type,parent_account_id,id,organization_id) VALUES (?,?,?,?,?,?)')
            .run(code, name, type, parentId, id, org)
        } else {
          db.prepare('UPDATE ledger_accounts SET code=?,name=?,type=?,parent_account_id=? WHERE id=? AND organization_id=?')
            .run(code, name, type, parentId, id, org)
        }
      } else if (command.action === 'delete') {
        if (before?.posted || before?.starter) throw new AccountError('Deactivate this account to preserve its history and links.')
        try {
          db.prepare('DELETE FROM ledger_accounts WHERE organization_id=? AND id=?').run(org, id)
        } catch (error) {
          if (error instanceof Error && error.message.includes('FOREIGN KEY')) {
            throw new AccountError('This account is referenced elsewhere. Deactivate it instead.')
          }
          throw error
        }
      } else {
        const active = command.action === 'activate'
        if (before?.active === active) return
        db.prepare('UPDATE ledger_accounts SET active=? WHERE organization_id=? AND id=?').run(Number(active), org, id)
      }
      const after = accounts(org).find(item => item.id === id)
      db.prepare(`INSERT INTO audit_events
        (id,organization_id,actor_id,occurred_at,action,subject_kind,subject_id,changes,correlation_id)
        VALUES (?,?,?,?,?,'ledger_account',?,?,?)`).run(randomUUIDv7(), org, user, new Date().toISOString(),
        'account.' + command.action, id, JSON.stringify({ before, after }), randomUUIDv7())
      db.exec('COMMIT')
    } finally {
      if (db.isTransaction) db.exec('ROLLBACK')
    }
  }

  function initialOrganization(user: string) {
    return db.prepare(`SELECT m.organization_id AS id FROM instance_settings i
      JOIN organization_members m ON m.organization_id=i.initial_organization_id
      JOIN organizations o ON o.id=m.organization_id
      WHERE m.user_id=? AND m.revoked_at IS NULL AND o.setup_stage='ready'`).get(user)?.id ?? null
  }
  return { read, write, initialOrganization, access }
}
