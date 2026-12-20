import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync, constants as sql } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

const directory = fileURLToPath(new URL('../migrations/', import.meta.url))

function loadMigrations(folder: string) {
  const names = readdirSync(folder).filter(name => name.endsWith('.sql')).sort()
  if (names[0] !== '0001_schema_migrations.sql') throw new Error('Missing migration baseline')
  return names.map((name, index) => {
    const version = index + 1
    if (!/^\d{4}_[a-z0-9_]+\.sql$/.test(name) || Number(name.slice(0, 4)) !== version) {
      throw new Error(`Invalid migration sequence at ${name}`)
    }
    const source = readFileSync(join(folder, name), 'utf8').replaceAll('\r\n', '\n')
    if (!source.trim()) throw new Error(`Empty migration: ${name}`)
    const checksum = createHash('sha256').update(source).digest('hex')
    return { version, name, source, checksum }
  })
}

// A script must never be able to commit part of the batch.
const restricted = new Set<number>([
  sql.SQLITE_TRANSACTION, sql.SQLITE_SAVEPOINT, sql.SQLITE_ATTACH, sql.SQLITE_DETACH,
  sql.SQLITE_PRAGMA,
])

export function openMigratedDatabase(path: string, folder = directory) {
  const migrations = loadMigrations(folder)
  const db = new DatabaseSync(path, { enableForeignKeyConstraints: true, timeout: 5000 })
  try {
    // REPLACE must also fire deletion guards on immutable records.
    db.exec('PRAGMA recursive_triggers = ON')
    db.exec('BEGIN IMMEDIATE')
    if (db.prepare('PRAGMA foreign_keys').get()?.foreign_keys !== 1) {
      throw new Error('Foreign keys must be enabled')
    }
    const existing = db.prepare("SELECT name FROM sqlite_schema WHERE name NOT GLOB 'sqlite_*'").all()
    const tracked = existing.some(row => row.name === 'schema_migrations')
    if (existing.length && !tracked) throw new Error('Refusing an untracked database')
    const history = tracked
      ? db.prepare('SELECT version, name, checksum FROM schema_migrations ORDER BY version').all()
      : []
    for (const [index, row] of history.entries()) {
      const expected = migrations[index]
      if (!expected || row.version !== expected.version || row.name !== expected.name ||
          row.checksum !== expected.checksum) {
        throw new Error(`Incompatible migration history at version ${row.version}`)
      }
    }
    const pending = migrations.slice(history.length)
    for (const migration of pending) {
      db.setAuthorizer(action => restricted.has(action) ? sql.SQLITE_DENY : sql.SQLITE_OK)
      try {
        db.exec(migration.source)
      } finally {
        db.setAuthorizer(null)
      }
      db.prepare('INSERT INTO schema_migrations(version, name, checksum) VALUES (?, ?, ?)')
        .run(migration.version, migration.name, migration.checksum)
    }
    if (pending.length && db.prepare('PRAGMA foreign_key_check').get()) {
      throw new Error('Foreign key violation after upgrade')
    }
    db.exec('COMMIT')
    return { db, applied: pending.map(item => item.name), version: migrations.length }
  } catch (error) {
    // Closing rolls back any transaction still in progress.
    db.close()
    throw error
  }
}
