import { beforeEach, afterEach, describe, expect, it } from 'vitest'
import type { DatabaseSync } from 'node:sqlite'
import { accountStore } from '../src/accounts.ts'
import { openMigratedDatabase } from '../src/migrate.ts'
import { setupStore } from '../src/setup.ts'
import { identityStore } from '../src/identity.ts'
import { booksResponse } from '../../../apps/api/src/accounts.ts'

const fields = { code:'6100', name:'Software Subscriptions', type:'expense', parentId:null } as const
describe('FR-ACC-001 chart of accounts', () => {
  let db: DatabaseSync
  let store: ReturnType<typeof accountStore>
  let user: string
  let org: string
  const list = () => store.read(user, org).accounts
  function create() {
    store.write(user, org, {action:'create', fields})
    return list().find(a => a.code === fields.code)!
  }
  beforeEach(() => {
    db = openMigratedDatabase(':memory:').db
    identityStore(db).createOwner('Owner','owner@example.org','hash','digest')
    user = String(db.prepare('SELECT id FROM user').get()?.id)
    const setup = setupStore(db)
    setup.advance(user, {step:'organization',business:{
      name:'Example',currency:'USD',basis:'cash',timezone:'UTC',month:1,
    }})
    org = String(db.prepare('SELECT id FROM organizations').get()?.id)
    setup.advance(user, {step:'chart',id:org})
    store = accountStore(db)
  })
  afterEach(() => db.close())

  it('creates a postable expense, protects posted history and allows deactivation', () => {
    const item = create()
    expect(item).toMatchObject({...fields, active:true})
    const cash = list().find(a => a.name === 'Cash')!
    function post(entry: string) {
      db.exec('BEGIN')
      try {
        db.prepare(`INSERT INTO journal_lines(id,organization_id,entry_id,account_id,position,side,amount_minor)
          VALUES (?,?,?,?,1,'debit',2500),(?,?,?,?,2,'credit',2500)`)
          .run(entry+'d',org,entry,item.id,entry+'c',org,entry,cash.id)
        db.prepare(`INSERT INTO journal_entries(id,organization_id,effective_date,description,currency,origin_kind,posted_at,actor_id)
          VALUES (?,?,'2026-01-01','Expense','USD','manual',CURRENT_TIMESTAMP,?)`).run(entry,org,user)
        db.exec('COMMIT')
      } finally { if (db.isTransaction) db.exec('ROLLBACK') }
    }
    post('first')
    const id = item.id
    expect(() => store.write(user,org,{action:'delete',id})).toThrow(/Deactivate/)
    expect(() => store.write(user,org,{action:'edit',id,fields:{...fields,type:'asset'}})).toThrow(/locked/)
    store.write(user,org,{action:'deactivate',id})
    expect(() => post('next')).toThrow(/inactive/)
    expect(db.prepare('SELECT count(*) AS n FROM journal_lines').get()?.n).toBe(2)
  })

  it('rejects duplicate codes without modifying accounts or audit history', () => {
    create()
    const before = store.read(user,org)
    expect(() => create()).toThrow(/already in use/)
    expect(store.read(user,org)).toEqual(before)
  })

  it('locks starter types but permits recoding, renaming and reactivation', () => {
    const id = list()[0].id
    expect(() => store.write(user,org,{action:'edit',id,fields})).toThrow(/locked/)
    store.write(user,org,{action:'edit',id,fields:{...fields,type:'asset',name:'Petty cash'}})
    store.write(user,org,{action:'deactivate',id})
    store.write(user,org,{action:'activate',id})
    expect(list().find(a => a.id===id)).toMatchObject({active:true, code:'6100',name:'Petty cash',starter:true})
  })

  it('rejects cycles and referenced deletions and audits removal of an unused child', () => {
    const parent = create()
    store.write(user,org,{action:'create',fields:{...fields,code:'6110',parentId:parent.id}})
    const child = list().find(a => a.code==='6110')!
    expect(() => store.write(user,org,{action:'edit',id:parent.id,fields:{...fields,parentId:child.id}})).toThrow(/cycle/)
    expect(() => store.write(user,org,{action:'delete',id:parent.id})).toThrow(/referenced/)
    store.write(user,org,{action:'delete',id:child.id})
    expect(store.read(user,org).activity[0].action).toBe('account.delete')
    expect(list().some(a => a.id===child.id)).toBe(false)
  })

  it('checks membership on every request and validates the response contract', () => {
    db.exec("UPDATE organization_members SET role='viewer'")
    const books = store.read(user,org)
    expect(books.writable).toBe(false)
    expect(booksResponse.safeParse(books).success).toBe(true)
    expect(booksResponse.safeParse({...books,accounts:undefined}).success).toBe(false)
    expect(() => create()).toThrow(/Read-only/)
    db.exec("UPDATE organization_members SET revoked_at=CURRENT_TIMESTAMP")
    expect(() => store.read(user,org)).toThrow(/Access denied/)
    expect(() => create()).toThrow(/Access denied/)
  })
})
