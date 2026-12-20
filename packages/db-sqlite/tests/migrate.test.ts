import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openMigratedDatabase } from '../src/migrate.ts'

describe('FR-DATA-003 SQLite schema migrations', () => {
  let folder: string
  let path: string
  const script = (name: string, sql: string) => writeFileSync(join(folder, name), sql)
  function upgrade() {
    const { db, applied } = openMigratedDatabase(path, folder)
    db.close()
    return applied
  }

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'freebooks-'))
    path = join(folder, 'test.db')
    const name = '0001_schema_migrations.sql'
    copyFileSync(new URL('../migrations/' + name, import.meta.url), join(folder, name))
  })
  afterEach(() => rmSync(folder, { recursive: true }))

  it('upgrades once and preserves users and exact prior balances', () => {
    script('0002_fixture.sql', `
      CREATE TABLE user (id TEXT PRIMARY KEY);
      CREATE TABLE postings (owner TEXT REFERENCES user(id), amount_minor INTEGER);
      INSERT INTO user VALUES ('owner');
      INSERT INTO postings VALUES ('owner', 9007199254740993);
    `)
    upgrade()
    script('0003_index.sql', 'CREATE INDEX by_owner ON postings(owner)')
    expect(upgrade()).toEqual(['0003_index.sql'])
    expect(upgrade()).toEqual([])
    const db = new DatabaseSync(path, { readOnly: true })
    try {
      const query = db.prepare('SELECT id, sum(amount_minor) AS total FROM user JOIN postings ON id = owner GROUP BY id')
      query.setReadBigInts(true)
      expect(query.all()).toEqual([{ id: 'owner', total: 9007199254740993n }])
    } finally {
      db.close()
    }
  })

  it.each(['INSERT INTO missing VALUES (1)', 'COMMIT'])('blocks writes and rolls back the batch on %s', failure => {
    upgrade()
    script('0002_setup.sql', 'CREATE TABLE items (id INTEGER)')
    script('0003_failure.sql', 'INSERT INTO items VALUES (1); ' + failure)
    expect(() => openMigratedDatabase(path, folder)).toThrow()
    expect(() => upgrade()).toThrow()
    const db = new DatabaseSync(path, { readOnly: true })
    try {
      expect(db.prepare("SELECT name FROM sqlite_schema WHERE name='items'").get()).toBeUndefined()
      expect(db.prepare('SELECT version FROM schema_migrations').all()).toEqual([{ version: 1 }])
    } finally {
      db.close()
    }
    script('0003_failure.sql', 'INSERT INTO items VALUES (1)')
    expect(upgrade()).toHaveLength(2)
  })

  it('rejects changed history and older clients', () => {
    script('0002_index.sql', 'CREATE TABLE example (id INTEGER)')
    upgrade()
    script('0002_index.sql', 'SELECT 1')
    expect(upgrade).toThrow(/Incompatible/)
    rmSync(join(folder, '0002_index.sql'))
    expect(upgrade).toThrow(/Incompatible/)
  })

  it('refuses an unrelated database', () => {
    const db = new DatabaseSync(path)
    db.exec('CREATE TABLE unrelated (id INTEGER)')
    db.close()
    expect(upgrade).toThrow(/untracked/)
  })

  it('rejects missing intermediate versions', () => {
    script('0003_gap.sql', 'SELECT 1')
    expect(upgrade).toThrow(/sequence/)
  })
})
