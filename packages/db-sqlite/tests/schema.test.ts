import { copyFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openMigratedDatabase } from '../src/migrate.ts'

const tables = `schema_migrations user session account verification instance_settings recovery_codes
  organizations organization_members organization_invitations organization_settings
  ledger_accounts account_roles journal_entries journal_lines journal_corrections
  customers services invoice_sequences invoices invoice_lines invoice_issues invoice_voids
  payments payment_allocations payment_reversals bank_connections bank_accounts bank_mappings
  import_batches bank_transactions provider_transactions csv_rows bank_transaction_versions
  bank_transaction_matches reconciliations reconciliation_openings reconciliation_items
  cleared_lines audit_events idempotency_keys`.split(/\s+/).sort()

it('FR-DATA-003 upgrades the real v1 schema once and preserves its history', () => {
  const folder = mkdtempSync(join(tmpdir(), 'freebooks-upgrade-'))
  try {
    const baseline = '0001_schema_migrations.sql'
    copyFileSync(new URL('../migrations/' + baseline, import.meta.url), join(folder, baseline))
    const file = join(folder, 'v1.sqlite')
    const v1 = openMigratedDatabase(file, folder)
    const first = v1.db.prepare('SELECT * FROM schema_migrations').get()
    v1.db.close()
    const v2 = openMigratedDatabase(file)
    v2.db.close()
    expect(v2.applied).toEqual(['0002_initial_schema.sql'])
    const retry = openMigratedDatabase(file)
    try {
      expect(retry.applied).toEqual([])
      expect(retry.db.prepare('SELECT * FROM schema_migrations WHERE version=1').get()).toEqual(first)
    } finally {
      retry.db.close()
    }
  } finally {
    rmSync(folder, { recursive: true })
  }
})

const lines = `
  INSERT INTO journal_lines(id, organization_id, entry_id, account_id, position, side, amount_minor)
  VALUES ('d','a','entry','cash',1,'debit',1000), ('c','a','entry','equity',2,'credit',1000);`
const seal = `
  INSERT INTO journal_entries(id, organization_id, effective_date, description, currency, origin_kind, posted_at, actor_id)
  VALUES ('entry','a','2026-01-01','Opening','USD','opening',CURRENT_TIMESTAMP,'u');`

describe('initial schema', () => {
  let db: DatabaseSync
  beforeEach(() => {
    db = openMigratedDatabase(':memory:').db
    db.exec(`
      INSERT INTO user(id,name,email,emailVerified,createdAt,updatedAt)
        VALUES ('u','User','u@example.org',1,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
      INSERT INTO organizations(id,business_name,setup_stage) VALUES ('a','A','ready'),('b','B','ready');
      INSERT INTO organization_settings(organization_id,timezone,fiscal_start_month,currency,currency_exponent)
        VALUES ('a','UTC',1,'USD',2);
      INSERT INTO ledger_accounts(id,organization_id,code,name,type)
        VALUES ('cash','a','100','Cash','asset'),('equity','a','300','Equity','equity'),
               ('other','b','100','Cash','asset');
    `)
  })
  afterEach(() => db.close())

  it('FR-DATA-003 creates all tables and valid foreign keys', () => {
    const names = db.prepare("SELECT name FROM sqlite_schema WHERE type='table'").all()
    expect(names.map(row => row.name).sort()).toEqual(tables)
    expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([])
    expect(db.prepare('PRAGMA integrity_check').get()).toEqual({ integrity_check: 'ok' })
  })

  it('NFR-SEC-002 rejects references across organizations', () => {
    db.exec('BEGIN')
    expect(() => db.exec(lines.replace("'cash'", "'other'"))).toThrow(/FOREIGN KEY/)
  })

  it('FR-LED-001 rejects unbalanced and orphaned lines', () => {
    db.exec('BEGIN;' + lines.replace('1000', '999'))
    expect(() => db.exec(seal)).toThrow(/unbalanced/)
    expect(() => db.exec('COMMIT')).toThrow(/FOREIGN KEY/)
  })

  it('FR-LED-001 seals a balanced journal against later edits', () => {
    db.exec('BEGIN;' + lines + seal + 'COMMIT')
    expect(() => db.exec('DELETE FROM journal_entries')).toThrow(/immutable/)
    expect(() => db.exec('UPDATE journal_lines SET amount_minor=1')).toThrow(/immutable/)
    expect(() => db.exec(lines.replace('INSERT', 'INSERT OR REPLACE'))).toThrow(/immutable/)
  })

  it('FR-REC-001 excludes the opening from statement activity', () => {
    db.exec('BEGIN;' + lines + seal + 'COMMIT')
    db.exec(`
      INSERT INTO reconciliations(id,organization_id,account_id,statement_end_date,opening_minor,closing_minor)
        VALUES ('r','a','cash','2026-01-31',1000,1000);
      INSERT INTO reconciliation_openings(id,organization_id,reconciliation_id,account_id,journal_line_id)
        VALUES ('o','a','r','cash','d');
    `)
    expect(() => db.exec(`
      INSERT INTO reconciliation_items(id,organization_id,reconciliation_id,account_id,journal_line_id,disposition)
        VALUES ('i','a','r','cash','d','cleared')
    `)).toThrow(/immutable/)
  })

  it('FR-INV-001 defaults to cash and freezes issued lines without a posting', () => {
    db.exec(`
      INSERT INTO customers(id,organization_id,display_name) VALUES ('customer','a','Customer');
      INSERT INTO ledger_accounts(id,organization_id,code,name,type) VALUES ('sales','a','400','Sales','income');
      INSERT INTO invoices(id,organization_id,customer_id,currency) VALUES ('inv','a','customer','USD');
      INSERT INTO invoice_lines(id,organization_id,invoice_id,position,description,quantity_micros,
        unit_price_micros,amount_minor,income_account_id)
        VALUES ('line','a','inv',1,'Service',500000,10010000,501,'sales');
      INSERT INTO invoice_issues(id,organization_id,invoice_id,number,issue_date,due_date,terms,
        seller_snapshot,customer_snapshot,basis,total_minor)
        VALUES ('issue','a','inv','1','2026-01-01','2026-01-01','Due now','A','Customer','cash',501);
    `)
    expect(() => db.exec('UPDATE invoice_lines SET amount_minor=500')).toThrow(/immutable/)
    expect(db.prepare('SELECT id FROM journal_entries').all()).toEqual([])
  })
})
