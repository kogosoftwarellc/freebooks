import { randomUUID, randomUUIDv7 } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'

// Better Auth 1.7 credential records share a transaction with local setup/recovery.
export function identityStore(db: DatabaseSync) {
  function write(action: () => boolean) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const accepted = action()
      db.exec(accepted ? 'COMMIT' : 'ROLLBACK')
      return accepted
    } catch (error) {
      if (db.isTransaction) db.exec('ROLLBACK')
      throw error
    }
  }

  function needsSetup() {
    return !db.prepare('SELECT 1 FROM instance_settings UNION ALL SELECT 1 FROM user LIMIT 1').get()
  }

  return {
    needsSetup,
    createOwner(name: string, email: string, passwordHash: string, digest: string) {
      return write(() => {
        if (!needsSetup()) return false
        const id = randomUUID()
        const now = new Date().toISOString()
        db.prepare('INSERT INTO user(id,name,email,emailVerified,createdAt,updatedAt) VALUES (?,?,?,0,?,?)')
          .run(id, name, email, now, now)
        db.prepare(`INSERT INTO account(id,accountId,providerId,userId,password,createdAt,updatedAt)
          VALUES (?,?,'credential',?,?,?,?)`).run(randomUUID(), id, id, passwordHash, now, now)
        db.prepare("INSERT INTO instance_settings(id,setup_stage,administrator_id) VALUES ('instance','organization',?)").run(id)
        db.prepare('INSERT INTO recovery_codes(id,user_id,digest) VALUES (?,?,?)').run(randomUUIDv7(), id, digest)
        return true
      })
    },
    recover(email: string, digest: string, passwordHash: string) {
      return write(() => {
        const row = db.prepare(`UPDATE recovery_codes SET consumed_at = CURRENT_TIMESTAMP
          WHERE digest = ? AND consumed_at IS NULL AND user_id = (SELECT id FROM user WHERE email = ?)
          RETURNING user_id`).get(digest, email)
        if (!row) return false
        const updated = db.prepare(`UPDATE account SET password = ?, updatedAt = ?
          WHERE userId = ? AND providerId = 'credential'`).run(passwordHash, new Date().toISOString(), row.user_id)
        if (updated.changes !== 1) return false
        db.prepare('DELETE FROM session WHERE userId = ?').run(row.user_id)
        return true
      })
    },
  }
}
