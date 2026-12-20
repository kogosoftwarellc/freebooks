import { Worker } from 'node:worker_threads'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { DatabaseSync } from 'node:sqlite'
import { decimal, minorUnits, type Draft, type JournalCommand } from '../../shared/src/journal.ts'
import { identityStore } from '../src/identity.ts'
import { setupStore } from '../src/setup.ts'
import { accountStore } from '../src/accounts.ts'
import { journalStore } from '../src/journal.ts'
import { openMigratedDatabase } from '../src/migrate.ts'

describe('FR-LED-001 and FR-LED-002', () => {
  let db: DatabaseSync
  let user: string
  let org: string
  let accounts: Record<string,string>
  const list = () => journalStore(db).read(user,org).entries
  const submit = (command: JournalCommand) => journalStore(db).write(user,org,command)
  const draft = (amount: string, credit = amount, expense = false): Draft => ({
    description: expense ? 'Supplies' : 'Sale',
    lines: [
      { accountId: accounts[expense ? '6000':'1000'], side:'debit', amountMinor:amount },
      { accountId: accounts[expense ? '1010':'4000'], side:'credit', amountMinor:credit },
    ],
  })
  const base = { key:'payment-123',date:'2026-03-31',currency:'USD' }
  const post = (entry:Draft) => submit({ ...base, action:'post',entry })
  const correction = (originalId:string): JournalCommand => ({
    ...base, key:'fix',action:'correct', originalId,reason:'Receipt correction',replacement:draft('2000','2000',true),
  })

  beforeEach(() => {
    db = openMigratedDatabase(':memory:').db
    identityStore(db).createOwner('Owner','owner@example.org','hash','digest')
    user = String(db.prepare('SELECT id FROM user').get()?.id)
    const setup = setupStore(db)
    setup.advance(user,{step:'organization',business:{ name:'Test',currency:'USD',basis:'cash',month:1,timezone:'UTC' }})
    org = String(db.prepare('SELECT id FROM organizations').get()?.id)
    setup.advance(user,{step:'chart',id:org})
    accounts = Object.fromEntries(accountStore(db).read(user,org).accounts.map(a => [a.code,a.id]))
  })
  afterEach(() => db.close())

  it('posts one balanced 100.00 USD entry and returns the same receipt on retry', () => {
    const receipt = post(draft('10000'))
    expect(post(draft('10000'))).toEqual(receipt)
    expect(list()).toMatchObject([{id:receipt.entryId, ...draft('10000')}])
    expect(db.prepare("SELECT count(*) AS n FROM audit_events WHERE action='journal.manual'").get()?.n).toBe(1)
  })

  it('rejects unbalanced 100.00 vs 99.00 and consumes no key or lines', () => {
    expect(() => post(draft('10000','9900'))).toThrow(/balance/)
    expect(db.prepare('SELECT 1 FROM journal_lines').get()).toBeUndefined()
    expect(db.prepare('SELECT 1 FROM idempotency_keys').get()).toBeUndefined()
    expect(list()).toEqual([])
  })

  it('rejects reuse of a key for a different amount', () => {
    post(draft('1000'))
    expect(() => post(draft('2000'))).toThrow(/submission key/)
    expect(list()).toMatchObject([draft('1000')])
  })

  it('preserves 30.00 and atomically reverses and replaces it with 20.00 exactly once', () => {
    const {entryId} = post(draft('3000','3000',true))
    const fix = correction(entryId)
    const receipt = submit(fix)
    expect(submit(fix)).toEqual(receipt)
    expect(() => submit({...fix,key:'again'})).toThrow(/already reversed/)
    const entries = list()
    expect(entries).toHaveLength(3)
    expect(entries.find(e => e.id === entryId)).toMatchObject({
      reversalId:receipt.entryId, replacementId:receipt.replacementId, ...draft('3000','3000',true),
    })
    expect(entries.find(e => e.id === receipt.entryId)).toMatchObject({
      originalId:entryId, reason:'Receipt correction', actor:'Owner',
      lines:[{side:'credit',amountMinor:'3000'},{side:'debit',amountMinor:'3000'}],
    })
    const net = entries.flatMap(e => e.lines).filter(l => l.accountId === accounts['6000'])
      .reduce((sum,l) => sum + BigInt(l.amountMinor) * (l.side === 'debit' ? 1n : -1n),0n)
    expect(net).toBe(2000n)
  })

  it('rolls back reversal, audit and key if replacement fails', () => {
    const {entryId} = post(draft('3000'))
    const fix = correction(entryId)
    db.exec("CREATE TRIGGER fail BEFORE INSERT ON journal_entries WHEN NEW.origin_kind='replacement' BEGIN SELECT RAISE(ABORT,'fault'); END")
    expect(() => submit(fix)).toThrow(/fault/)
    expect(list()).toHaveLength(1)
    expect(db.prepare("SELECT 1 FROM audit_events WHERE action='journal.reversal'").get()).toBeUndefined()
    db.exec('DROP TRIGGER fail')
    submit(fix)
    expect(list()).toHaveLength(3)
  })

  it('blocks early corrections and locked dates but permits a later reversal', () => {
    const {entryId} = post(draft('1000'))
    const reverse = {...base, action:'correct',originalId:entryId,reason:'Duplicate',key:'reverse'} as const
    expect(() => submit({...reverse,date:'2026-03-30'})).toThrow(/original/)
    db.exec("UPDATE organization_settings SET locked_through='2026-03-31'")
    expect(() => submit(reverse)).toThrow(/after/)
    expect(() => submit({...base,action:'post',entry:draft('1'),key:'locked'})).toThrow(/after/)
    submit({...reverse,date:'2026-04-01'})
    expect(list().map(e => e.date)).toEqual(['2026-04-01','2026-03-31'])
  })

  it('blocks inactive accounts, unknown accounts, mismatched currencies and unauthorized writes', () => {
    const {entryId} = post(draft('1000'))
    db.exec("UPDATE ledger_accounts SET active=0 WHERE code='1000'")
    expect(() => submit(correction(entryId))).toThrow(/inactive/)
    expect(() => submit({...base,key:'next',action:'post',entry:draft('1')})).toThrow(/active/)
    accounts['1000']='foreign'
    expect(() => submit({...base,key:'next',action:'post',entry:draft('1')})).toThrow(/active/)
    expect(() => submit({...base,key:'next',currency:'JPY',action:'post',entry:draft('1')})).toThrow(/Currency/)
    db.exec("UPDATE organization_members SET role='viewer'")
    expect(() => post(draft('1000'))).toThrow(/Read-only/)
    expect(() => journalStore(db).read(user,'other')).toThrow(/Access denied/)
  })

  it('stores large amounts exactly and validates decimal input', () => {
    expect(minorUnits('1.201',2)).toBeNull()
    expect(minorUnits('1.00',0)).toBeNull()
    expect(minorUnits('0.001',3)).toBe(1n)
    expect(decimal(9007199254740993n,2)).toBe('90071992547409.93')
    for (const value of ['0','-1','1.5','9223372036854775808']) {
      expect(() => post(draft(value))).toThrow(/positive/)
    }
    post(draft('9007199254740993'))
    expect(list()[0].lines[0].amountMinor).toBe('9007199254740993')
  })

  it('NFR-DATA-001 rolls back a failure on the second line', () => {
    db.exec("CREATE TRIGGER interrupt BEFORE INSERT ON journal_lines WHEN NEW.position=2 BEGIN SELECT RAISE(ABORT,'interrupt'); END")
    expect(() => post(draft('2500'))).toThrow(/interrupt/)
    for (const table of ['journal_lines','journal_entries','idempotency_keys']) {
      expect(db.prepare('SELECT 1 FROM '+table).get()).toBeUndefined()
    }
  })

  it('NFR-DATA-001 serializes concurrent retries on separate connections and survives restart', async () => {
    const folder = mkdtempSync(join(tmpdir(),'freebooks-journal-'))
    const path = join(folder,'test.sqlite')
    const command = { ...base,action:'post',entry:draft('7500') }
    db.prepare('VACUUM INTO ?').run(path)
    const barrier = new SharedArrayBuffer(4)
    const run = () => new Promise<string>((resolve,reject) => {
      const worker = new Worker(`
        const { workerData, parentPort } = require('node:worker_threads')
        const { DatabaseSync } = require('node:sqlite')
        const { path, org, user, command, barrier, modulePath } = workerData
        const { journalStore } = require(modulePath)
        const connection = new DatabaseSync(path, {timeout: 5000})
        const ready = new Int32Array(barrier)
        Atomics.add(ready,0,1)
        Atomics.notify(ready,0)
        Atomics.wait(ready,0,1,2000)
        const result = journalStore(connection).write(user,org,command)
        connection.close()
        parentPort.postMessage(result.entryId)
      `, { eval:true, execArgv:[], workerData:{
        path,user,org,command,barrier,modulePath:join(import.meta.dirname,'../src/journal.ts'),
      } })
      worker.once('error',reject)
      worker.once('message',resolve)
    })
    try {
      const [a,b] = await Promise.all([run(),run()])
      expect(a).toBe(b)
      const reopened = openMigratedDatabase(path).db
      try {
        expect(journalStore(reopened).read(user,org).entries.map(e => e.id)).toEqual([a])
      } finally { reopened.close() }
    } finally { rmSync(folder,{recursive:true,force:true}) }
  })

  it('does not correct a bank-matched journal', () => {
    const {entryId} = post(draft('1000'))
    db.prepare("INSERT INTO bank_accounts(id,organization_id,name,currency) VALUES ('bank',?,'Bank','USD')").run(org)
    db.prepare(`INSERT INTO bank_mappings(id,organization_id,bank_account_id,account_id,mapped_at)
      VALUES ('link',?,'bank',?,CURRENT_TIMESTAMP)`).run(org,accounts['1000'])
    db.prepare(`INSERT INTO import_batches(id,organization_id,source_kind,status,imported_at,bank_account_id,file_digest,column_mapping)
      VALUES ('batch',?,'csv','done',CURRENT_TIMESTAMP,'bank','digest','{}')`).run(org)
    db.prepare(`INSERT INTO bank_transactions(id,organization_id,bank_account_id,review_state)
      VALUES ('import',?,'bank','matched')`).run(org)
    db.prepare(`INSERT INTO bank_transaction_versions(id,organization_id,transaction_id,revision,batch_id,
      transaction_date,amount_minor,currency,description,source_status)
      VALUES ('version',?,'import',1,'batch','2026-03-31',1000,'USD','Sale','posted')`).run(org)
    db.prepare(`INSERT INTO bank_transaction_matches(id,organization_id,transaction_id,evidence_revision,
      bank_account_id,account_id,mapping_id,journal_line_id,confirmed_by,confirmed_at)
      SELECT 'match',organization_id,'import',1,'bank',account_id,'link',id,?,CURRENT_TIMESTAMP
      FROM journal_lines WHERE entry_id=? AND position=1`).run(user,entryId)
    expect(() => submit(correction(entryId))).toThrow(/matched/)
    expect(list()).toHaveLength(1)
  })
})
