import { openMigratedDatabase } from './migrate.ts'

const path = process.argv[2]
if (!path || path.startsWith('-') || process.argv.length !== 3 || path === ':memory:') {
  console.error('Usage: npm run db:migrate -- <database-file>')
  process.exitCode = 1
} else {
  const { db, applied, version } = openMigratedDatabase(path)
  db.close()
  console.log(`SQLite schema v${version}. Applied ${applied.length} migration(s).`)
}
