import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { DatabaseSync } from 'node:sqlite'
import { identityStore } from '../src/identity.ts'
import { openMigratedDatabase } from '../src/migrate.ts'
import { setupStore } from '../src/setup.ts'

const business = { name: 'River Books', basis: 'cash', currency: 'USD', timezone: 'UTC', month: 1 } as const
const create = { step: 'organization', business } as const

describe('FR-SYS-001 first business', () => {
  let db: DatabaseSync
  let user: string
  let store: ReturnType<typeof setupStore>
  beforeEach(() => {
    db = openMigratedDatabase(':memory:').db
    identityStore(db).createOwner('Owner', 'owner@example.org', 'hash', 'digest')
    user = String(db.prepare('SELECT id FROM user').get()?.id)
    store = setupStore(db)
  })
  afterEach(() => db.close())

  function review() {
    expect(store.advance(user, create)).toBe(200)
    const state = setupStore(db).read(user)
    if (state?.stage !== 'chart') throw new Error('Missing review')
    expect(state.business).toEqual(business)
    return { step: 'chart', id: state.id } as const
  }

  it('FR-ACC-002 resumes once, keeps role links and preserves custom names', () => {
    const finish = review()
    expect(review()).toEqual(finish)
    expect(store.advance(user, finish)).toBe(200)
    db.exec("UPDATE ledger_accounts SET name='Petty Cash' WHERE code='1000'")
    expect(store.advance(user, finish)).toBe(200)
    const state = store.read(user)
    expect(state).toMatchObject({ stage: 'ready', accounts: expect.arrayContaining([expect.objectContaining({ name: 'Petty Cash' })]) })
    expect(db.prepare('SELECT count(*) AS n FROM organizations').get()?.n).toBe(1)
    expect(db.prepare('SELECT count(*) AS n FROM ledger_accounts').get()?.n).toBe(7)
    expect(db.prepare('SELECT count(DISTINCT account_id) AS n FROM account_roles').get()?.n).toBe(7)
    expect(db.prepare('SELECT count(*) AS n FROM audit_events').get()?.n).toBe(2)
    expect(db.prepare('SELECT 1 FROM journal_entries').get()).toBeUndefined()
    expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([])
  })

  it('rolls back partial charts and retries from saved settings', () => {
    const finish = review()
    db.exec("CREATE TRIGGER fail_chart BEFORE INSERT ON ledger_accounts WHEN NEW.code='3000' BEGIN SELECT RAISE(ABORT,'failure'); END")
    expect(() => store.advance(user, finish)).toThrow(/failure/)
    expect(db.prepare('SELECT 1 FROM ledger_accounts').get()).toBeUndefined()
    expect(store.read(user)?.stage).toBe('chart')
    db.exec('DROP TRIGGER fail_chart')
    expect(store.advance(user, finish)).toBe(200)
  })

  it('FR-SET-001 saves accrual and currency precision without overwriting on conflicting retries', () => {
    const settings = { ...business, basis: 'accrual', currency: 'JPY', month: 4 } as const
    expect(store.advance(user, { step: 'organization', business: settings })).toBe(200)
    expect(store.advance(user, create)).toBe(409)
    expect(store.read(user)).toMatchObject({ business: settings })
    expect(db.prepare('SELECT currency_exponent FROM organization_settings').get()?.currency_exponent).toBe(0)
  })

  it('FR-ORG-001 rejects other organizations and rechecks active ownership', () => {
    const finish = review()
    expect(store.advance(user, { ...finish, id: 'other' })).toBe(403)
    expect(store.advance('another', finish)).toBe(403)
    db.exec('UPDATE organization_members SET revoked_at=CURRENT_TIMESTAMP')
    expect(store.read(user)).toBeNull()
    expect(store.advance(user, finish)).toBe(403)
  })
})
