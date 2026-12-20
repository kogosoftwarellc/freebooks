import { expect, it } from 'vitest'
import { openMigratedDatabase } from '../src/migrate.ts'
import { identityStore } from '../src/identity.ts'

it('FR-SYS-001 rolls back failed setup and permits only one instance administrator', () => {
  const { db } = openMigratedDatabase(':memory:')
  try {
    const store = identityStore(db)
    const create = () => store.createOwner('Owner', 'owner@example.org', 'test-hash', 'test-digest')
    db.exec("CREATE TRIGGER fail_setup BEFORE INSERT ON recovery_codes BEGIN SELECT RAISE(ABORT, 'test failure'); END")
    expect(create).toThrow(/test failure/)
    expect(store.needsSetup()).toBe(true)
    db.exec('DROP TRIGGER fail_setup')
    expect(create()).toBe(true)
    expect(create()).toBe(false)
    expect(db.prepare('SELECT administrator_id FROM instance_settings').get()?.administrator_id)
      .toBe(db.prepare('SELECT id FROM user').get()?.id)
  } finally {
    db.close()
  }
})

it('FR-AUTH-001 keeps the recovery code usable if password replacement fails', () => {
  const { db } = openMigratedDatabase(':memory:')
  try {
    const store = identityStore(db)
    const email = 'owner@example.org'
    store.createOwner('Owner', email, 'old-hash', 'test-digest')
    db.exec("CREATE TRIGGER fail_reset BEFORE UPDATE ON account BEGIN SELECT RAISE(ABORT, 'test failure'); END")
    expect(() => store.recover(email, 'test-digest', 'new-hash')).toThrow(/test failure/)
    db.exec('DROP TRIGGER fail_reset')
    expect(store.recover(email, 'test-digest', 'new-hash')).toBe(true)
    expect(store.recover(email, 'test-digest', 'another-hash')).toBe(false)
  } finally {
    db.close()
  }
})
