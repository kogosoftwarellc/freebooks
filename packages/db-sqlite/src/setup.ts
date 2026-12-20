import { randomUUIDv7 } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { starterAccounts, type Business, type SetupCommand, type SetupState } from '../../shared/src/setup.ts'

export function setupStore(db: DatabaseSync) {
  function read(user: string): SetupState | null {
    const instance = db.prepare("SELECT initial_organization_id FROM instance_settings WHERE id='instance' AND administrator_id=?").get(user)
    if (!instance) return null
    const id = instance.initial_organization_id
    if (id === null) return { stage: 'organization' }
    if (typeof id !== 'string') throw new Error('Invalid organization reference')
    const row = db.prepare(`
      SELECT o.setup_stage AS stage, o.business_name AS name, s.timezone, s.currency,
             s.fiscal_start_month AS month, s.basis
      FROM organizations o JOIN organization_settings s ON s.organization_id=o.id
      JOIN organization_members m ON m.organization_id=o.id
      WHERE o.id=? AND m.user_id=? AND m.role='owner' AND m.revoked_at IS NULL
    `).get(id, user)
    if (!row) return null
    const { stage, ...business } = row
    if (stage !== 'ready' && stage !== 'chart') throw new Error('Invalid setup stage')
    const accounts = db.prepare(`
      SELECT a.code, a.name, a.type FROM account_roles r
      JOIN ledger_accounts a ON a.id=r.account_id AND a.organization_id=r.organization_id
      WHERE r.organization_id=? ORDER BY a.code
    `).all(id)
    return { stage, id, business: business as Business, accounts: accounts as SetupStateAccounts }
  }

  function createBusiness(user: string, settings: Business) {
    const id = randomUUIDv7()
    const exponent = new Intl.NumberFormat('en', {
      style: 'currency', currency: settings.currency,
    }).resolvedOptions().maximumFractionDigits
    if (exponent === undefined) throw new Error('Unknown currency precision')
    db.prepare("INSERT INTO organizations(id,business_name,setup_stage) VALUES (?,?,'chart')").run(id, settings.name)
    db.prepare("INSERT INTO organization_members(id,organization_id,user_id,role) VALUES (?,?,?,'owner')")
      .run(randomUUIDv7(), id, user)
    db.prepare(`INSERT INTO organization_settings
      (organization_id,timezone,fiscal_start_month,currency,currency_exponent,basis)
      VALUES (?,?,?,?,?,?)`).run(id, settings.timezone, settings.month, settings.currency, exponent, settings.basis)
    db.prepare("UPDATE instance_settings SET initial_organization_id=?, setup_stage='chart' WHERE id='instance'").run(id)
    return id
  }

  function initialize(id: string) {
    const account = db.prepare('INSERT INTO ledger_accounts(id,organization_id,code,name,type) VALUES (?,?,?,?,?)')
    const role = db.prepare('INSERT INTO account_roles(id,organization_id,role_key,account_id) VALUES (?,?,?,?)')
    for (const item of starterAccounts) {
      const accountId = randomUUIDv7()
      account.run(accountId, id, item.code, item.name, item.type)
      role.run(randomUUIDv7(), id, item.role, accountId)
    }
    db.prepare("UPDATE organizations SET setup_stage='ready' WHERE id=?").run(id)
    db.prepare("UPDATE instance_settings SET setup_stage='ready' WHERE initial_organization_id=?").run(id)
    return id
  }

  function advance(user: string, command: SetupCommand) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const current = read(user)
      if (!current || (command.step === 'chart' &&
          (current.stage === 'organization' || command.id !== current.id))) return 403
      if (command.step !== current.stage) {
        if (command.step === 'organization' && current.stage !== 'organization') {
          const saved = current.business
          for (const key of Object.keys(saved) as (keyof Business)[]) {
            if (saved[key] !== command.business[key]) return 409
          }
        }
        return 200
      }
      const id = command.step === 'organization' ? createBusiness(user, command.business) : initialize(command.id)
      db.prepare(`INSERT INTO audit_events
        (id,organization_id,actor_id,occurred_at,action,subject_kind,subject_id,correlation_id)
        VALUES (?,?,?,? ,?,'organization',?,?)`).run(
        randomUUIDv7(), id, user, new Date().toISOString(),
        command.step === 'organization' ? 'organization.created' : 'chart.initialized', id, randomUUIDv7())
      db.exec('COMMIT')
      return 200
    } finally {
      if (db.isTransaction) db.exec('ROLLBACK')
    }
  }
  return { read, advance }
}

type SetupStateAccounts = Extract<SetupState, { id: string }>['accounts']
