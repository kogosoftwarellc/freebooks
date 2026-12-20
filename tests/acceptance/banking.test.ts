import { bankingContract } from '../contracts/banking.ts'
import { bankReader } from '../../packages/db-sqlite/src/bank-read.ts'
import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, it, describe, expect } from 'vitest'
import type { DatabaseSync } from 'node:sqlite'
import { openMigratedDatabase } from '../../packages/db-sqlite/src/migrate.ts'
import { identityStore } from '../../packages/db-sqlite/src/identity.ts'
import { setupStore } from '../../packages/db-sqlite/src/setup.ts'
import { accountStore } from '../../packages/db-sqlite/src/accounts.ts'
import { journalStore } from '../../packages/db-sqlite/src/journal.ts'
import { banking } from '../../apps/api/src/banking.ts'
import { plaid } from '../../packages/banking/src/plaid.ts'
import { target, type Row, type Filter } from '../../packages/shared/src/banking.ts'
import { request, response, type Command, type Review } from '../../packages/shared/src/bank-api.ts'

describe.each(['cash', 'accrual'] as const)('banking %s', (basis) => {
  let db: DatabaseSync,
    org: string,
    user: string,
    account: string,
    ledger: Record<string, string>,
    execute: ReturnType<typeof banking>
  let pages: unknown[], calls: Record<string, unknown>[]
  const key = randomUUID
  async function run(c: Command) {
    return response.parse(await execute(user, org, request.parse(c)))
  }
  const list = async (filter: Filter = {}) => (await run({ action: 'list', filter })).page!
  const details = async (r: Row) => (await run({ action: 'details', id: r.id })).details!
  const mapping = { date: 0, description: 1, amount: 2, payee: 3 }
  const csv = (rows: string, a = account) =>
    run({ action: 'import', account: a, file: 'date,description,amount,payee\n' + rows, mapping })
  const create = async (name: string) => (await run({ action: 'create', name, key: key() })).id!
  const map = (a = account, l = ledger['1010']) =>
    run({ action: 'map', key: key(), account: a, previous: null, ledger: l })
  const review = async (rows: Row[], decision: Review['decision'], k = key()) =>
    (await run({ action: 'review', items: rows.map(target), decision, key: k })).results!
  const categorize = (): Review['decision'] => ({ kind: 'categorize', category: ledger['6000'] })
  const journal = () => journalStore(db).read(user, org).entries
  const expense = '2026-03-01,OFFICE SUPPLY,-25.00,Acme'
  const exclude = { kind: 'exclude', reason: 'Duplicate' } as const
  beforeEach(async () => {
    db = openMigratedDatabase(':memory:').db
    identityStore(db).createOwner('Owner', 'owner@example.org', 'hash', 'digest')
    user = String(db.prepare('SELECT id FROM user').get()?.id)
    const setup = setupStore(db)
    setup.advance(user, {
      step: 'organization',
      business: { name: 'Test', currency: 'USD', basis, month: 1, timezone: 'UTC' },
    })
    org = String(db.prepare('SELECT id FROM organizations').get()?.id)
    setup.advance(user, { step: 'chart', id: org })
    ledger = Object.fromEntries(
      accountStore(db)
        .read(user, org)
        .accounts.map((a) => [a.code, a.id])
    )
    calls = []
    pages = []
    execute = banking(
      db,
      plaid(
        { PLAID_CLIENT_ID: 'fake', PLAID_SECRET: 'fake', PLAID_ENV: 'sandbox', PLAID_TOKEN_KEY: 'ab'.repeat(32) },
        async (url, options) => {
          calls.push(JSON.parse(String(options?.body)))
          const data = String(url).endsWith('exchange')
            ? { item_id: 'item', access_token: 'never-return' }
            : String(url).endsWith('create')
            ? { link_token: 'link' }
            : String(url).endsWith('remove')
            ? { request_id: 'ok' }
            : pages.shift()
          return Response.json(data ?? {}, { status: data ? 200 : 503 })
        }
      )
    )
    account = await create('Checking')
  })
  afterEach(() => db.close())
  bankingContract(() => bankReader(db, user, org))
  it('FR-TXN-008 retries a file, preserves quoted identical rows, rejects bad dates, precision and currency', async () => {
    const file = '2026-03-01,"Office, Inc",-25.00,A\n'.repeat(2)
    expect(await csv(file)).toEqual(await csv(file))
    const bad = 'date,description,amount,payee\n2026-02-30,X,2,A\n2026-01-01,Y,1.123,B'
    const { preview } = await run({ action: 'preview', file: bad, mapping })
    expect(preview?.every((r) => r.error)).toBe(true)
    await expect(run({ action: 'import', account, file: bad, mapping })).rejects.toThrow()
    await expect(
      run({
        action: 'import',
        account,
        file: 'd,x,a,c\n2026-03-01,X,12,EUR',
        mapping: { date: 0, description: 1, amount: 2, currency: 3 },
      })
    ).rejects.toThrow()
    expect((await list()).items.map((r) => r.description)).toEqual(['Office, Inc', 'Office, Inc'])
  })
  it('FR-TXN-009/010 scopes, combines inclusive signed filters and pages stable dates', async () => {
    await csv((expense + '\n').repeat(50) + expense.replace('Acme', 'Bob'))
    const savings = await create('Savings')
    await csv(expense, savings)
    const rows = await list({ account, page: 2 })
    expect(rows.items).toHaveLength(1)
    expect(rows.items[0].id).toBe(
      [...rows.items, ...(await list({ account })).items]
        .map((r) => r.id)
        .sort()
        .at(-1)
    )
    expect((await list({ account: savings })).total).toBe(1)
    expect((await list({ account, text: 'bob', status: 'unreviewed' })).total).toBe(1)
    expect(
      (await list({ text: 'supply', from: '2026-03-01', to: '2026-03-05', min: '-30', max: '-25' })).total
    ).toBe(52)
    await expect(list({ min: '1', max: '0' })).rejects.toThrow()
    await expect(execute(user, key(), { action: 'list', filter: {} })).rejects.toThrow()
  })
  it('FR-BANK-002 FR-TXN-001/007/012 missing or foreign mapping, ambiguous deposit, atomic posting and replay', async () => {
    await csv(expense + '\n2026-02-01,Unknown,500.00,')
    expect((await review([(await list()).items[0]], categorize()))[0].error).toMatch(/Map/)
    await expect(map(account, key())).rejects.toThrow()
    await map()
    const [r] = (await list()).items,
      k = key()
    expect(await review([r], categorize(), k)).toEqual([{ id: r.id, error: null }])
    await review([r], categorize(), k)
    expect(journal()).toMatchObject([
      {
        lines: [
          { side: 'credit', accountId: ledger['1010'], amountMinor: '2500' },
          { side: 'debit', accountId: ledger['6000'], amountMinor: '2500' },
        ],
      },
    ])
    expect((await list()).items[0].description).toBe('Unknown')
    const posted = (await details(r)).item
    expect(posted.entry).toBe(journal()[0].id)
    expect((await review([posted], exclude))[0].error).toBeTruthy()
  })
  it('FR-TXN-003/004/012 pairs a transfer, retires with reason and matches the later side once', async () => {
    const savings = await create('Savings')
    await map()
    await map(savings, ledger['1000'])
    await csv('2026-01-01,Move,-100,A')
    await csv('2026-01-01,Move,100,B', savings)
    const [a, b] = (await list()).items
    expect((await review([a], { kind: 'transfer', other: target(b) }))[0].error).toBeNull()
    expect(journal()[0].lines).toEqual(
      expect.arrayContaining([
        { accountId: ledger['1010'], side: 'credit', amountMinor: '10000' },
        { accountId: ledger['1000'], side: 'debit', amountMinor: '10000' },
      ])
    )
    const linked = (await details(b)).item
    await review([linked], { kind: 'retire', reason: 'Check receipt' })
    const r = await details(b)
    expect((await review([r.item], { kind: 'transfer', other: target(a) }))[0].error).toMatch(/already created/)
    expect(r.events.at(-1)?.entry).toBe(linked.entry)
    expect(r.events.at(-1)?.reason).toBe('Check receipt')
    expect((await review([r.item], { kind: 'match', line: key() }))[0].error).toBeTruthy()
    const k = key(),
      decision = { kind: 'match', line: r.matches[0].id } as const
    await review([r.item], decision, k)
    await review([r.item], decision, k)
    expect((await details(b)).events.filter((e) => e.action === 'bank.match')).toHaveLength(1)
    expect(journal()).toHaveLength(1)
  })
  it('FR-TXN-007/010/011/012/014 excludes and restores, preserves reason, refuses stale and viewer actions', async () => {
    await map()
    await csv(expense + '\n' + expense)
    const rows = (await list()).items
    await review(rows, exclude)
    expect((await list()).total).toBe(0)
    const all = await list({ status: 'all' })
    expect(all.items.every((r) => r.reason === 'Duplicate')).toBe(true)
    for (const r of all.items) await review([r], { kind: 'restore' })
    expect((await review(rows, categorize())).every((r) => r.error)).toBe(true)
    const history = (await details(rows[0])).events
    expect(history[0]).toMatchObject({ actor: 'Owner', reason: 'Duplicate' })
    expect(history[1].action).toBe('bank.restore')
    db.prepare("UPDATE organization_members SET role='viewer'").run()
    expect((await list()).total).toBe(2)
    await expect(review(rows, exclude)).rejects.toThrow()
    expect(journal()).toHaveLength(0)
  })
  it('FR-TXN-014 skips a newly matched item and retries per item', async () => {
    await map()
    await csv((expense + '\n').repeat(3))
    const [original, ...rows] = (await list()).items
    await review([original], categorize())
    await review([rows[0]], { kind: 'match', line: (await details(original)).item.line! })
    // An occupied line is unavailable. Match a separate manual expense instead.
    journalStore(db).write(user, org, {
      action: 'post',
      key: key(),
      date: '2026-03-01',
      currency: 'USD',
      entry: {
        description: 'Paid',
        lines: [
          { accountId: ledger['1010'], side: 'credit', amountMinor: '2500' },
          { accountId: ledger['6000'], side: 'debit', amountMinor: '2500' },
        ],
      },
    })
    await review([rows[0]], { kind: 'match', line: (await details(rows[0])).matches[0].id })
    const k = key(),
      results = await review(rows, categorize(), k)
    expect(results[0].error).toBeTruthy()
    expect(results[1].error).toBeNull()
    expect(await review(rows, categorize(), k)).toEqual(results)
    expect(journal()).toHaveLength(3)
  })
  it('FR-TXN-004 refuses retirement after reconciliation', async () => {
    await map()
    await csv(expense)
    const [r] = (await list()).items
    await review([r], categorize())
    const linked = (await details(r)).item
    const rec = key()
    db.prepare(
      'INSERT INTO reconciliations(id,organization_id,account_id,statement_end_date,opening_minor,closing_minor) VALUES(?,?,?,?,0,-2500)'
    ).run(rec, org, ledger['1010'], '2026-03-31')
    db.prepare(
      "INSERT INTO reconciliation_items(id,organization_id,reconciliation_id,account_id,journal_line_id,disposition) VALUES(?,?,?,?,?,'cleared')"
    ).run(key(), org, rec, ledger['1010'], linked.line)
    db.prepare('UPDATE reconciliations SET finalized_at=?,reviewer_id=? WHERE id=?').run(
      new Date().toISOString(),
      user,
      rec
    )
    db.prepare(
      'INSERT INTO cleared_lines(id,organization_id,journal_line_id,reconciliation_id,cleared_at) VALUES(?,?,?,?,?)'
    ).run(key(), org, linked.line, rec, new Date().toISOString())
    expect((await review([linked], { kind: 'retire', reason: 'Wrong line' }))[0].error).toMatch(/Reconciled/)
    expect((await details(r)).item.line).toBe(linked.line)
  })
  it('FR-TXN-001 blocks locked dates and rolls back an interrupted link', async () => {
    await map()
    await csv(expense)
    const rows = (await list()).items
    db.exec("UPDATE organization_settings SET locked_through='2026-03-01'")
    expect((await review(rows, categorize()))[0].error).toMatch(/locked/)
    db.exec(
      "UPDATE organization_settings SET locked_through=NULL; CREATE TRIGGER simulate_failure BEFORE INSERT ON bank_transaction_matches BEGIN SELECT RAISE(ABORT,'interrupted'); END"
    )
    await expect(review(rows, categorize())).rejects.toThrow('interrupted')
    expect(journal()).toEqual([])
    expect((await list()).items).toEqual(rows)
  })
  it('FR-TXN-004 matches a recorded receipt without recognizing income twice and rejects a different amount', async () => {
    await map()
    await csv('2026-03-02,Payment,500,Client\n2026-03-01,Other,501,Client')
    journalStore(db).write(user, org, {
      action: 'post',
      key: key(),
      date: '2026-03-01',
      currency: 'USD',
      entry: {
        description: 'Existing receipt',
        lines: [
          { accountId: ledger['1010'], side: 'debit', amountMinor: '50000' },
          { accountId: ledger['4000'], side: 'credit', amountMinor: '50000' },
        ],
      },
    })
    const [exact, other] = (await list()).items
    const line = (await details(exact)).matches[0].id
    expect((await review([other], { kind: 'match', line }))[0].error).toBeTruthy()
    expect((await review([exact], { kind: 'match', line }))[0].error).toBeNull()
    expect(journal()).toHaveLength(1)
    expect((await list()).items).toEqual([other])
  })
  it('FR-TXN-003 links a separately imported side to a manual transfer', async () => {
    await map()
    journalStore(db).write(user, org, {
      action: 'post',
      key: key(),
      date: '2026-01-01',
      currency: 'USD',
      entry: {
        description: 'Manual transfer',
        lines: [
          { accountId: ledger['1010'], side: 'credit', amountMinor: '10000' },
          { accountId: ledger['1000'], side: 'debit', amountMinor: '10000' },
        ],
      },
    })
    await csv('2026-01-01,Move,-100,A')
    const [r] = (await list()).items
    const candidate = (await details(r)).matches[0]
    expect((await review([r], { kind: 'match', line: candidate.id }))[0].error).toBeNull()
    expect(journal()).toHaveLength(1)
  })
  it('FR-TXN-001 FR-BANK-002 confirmed income uses exact cents and retains the original mapping', async () => {
    await map()
    await csv('2026-01-01,Sale,90071992547409.93,Customer')
    const [r] = (await list()).items
    const post = { kind: 'categorize', category: ledger['4000'] } as const
    await review([r], post)
    expect(journal()[0].lines).toEqual([
      { accountId: ledger['1010'], side: 'debit', amountMinor: '9007199254740993' },
      { accountId: ledger['4000'], side: 'credit', amountMinor: '9007199254740993' },
    ])
    await run({ action: 'map', account, previous: r.mapping, ledger: ledger['1000'], key: key() })
    expect(db.prepare('SELECT mapping_id FROM bank_transaction_matches').get()?.mapping_id).toBe(r.mapping)
  })
  it('FR-TXN-012 stale review after exclusion is rejected before posting', async () => {
    await map()
    await csv(expense)
    const rows = (await list()).items
    await review(rows, exclude)
    expect((await review(rows, categorize()))[0].error).toMatch(/Refresh/)
    expect(journal()).toEqual([])
    expect((await list({ status: 'excluded' })).total).toBe(1)
  })
  const transaction = {
    transaction_id: 'T',
    account_id: 'bank',
    date: '2026-03-01',
    name: 'Supplies',
    amount: 25,
    pending: false,
    iso_currency_code: 'USD',
  }
  function feed(added: unknown[] = [transaction]) {
    return {
      accounts: [{ account_id: 'bank', name: 'Bank', balances: { iso_currency_code: 'USD' } }],
      added,
      modified: [],
      removed: [],
      next_cursor: key(),
      has_more: false,
    }
  }
  async function connect() {
    await run({ action: 'link' })
    expect(calls[0].transactions).toEqual({ days_requested: 90 })
    return (await run({ action: 'connect', token: 'public' })).id!
  }
  const sync = (id: string) => run({ action: 'sync', id })
  it('FR-BANK-001/003 FR-TXN-007 initial and concurrent refresh, failed page, replay and disconnect', async () => {
    const id = await connect()
    pages.push({ ...feed(), has_more: true })
    await expect(sync(id)).rejects.toThrow()
    expect((await list()).total).toBe(0)
    expect((await list()).pendingFeeds).toMatchObject([{ id, failed: 1 }])
    pages.push(feed())
    await Promise.all([sync(id), sync(id)])
    expect(calls).toHaveLength(5)
    expect(calls.at(-1)?.cursor).toBeUndefined()
    const page = await list()
    expect(page.total).toBe(1)
    expect(page.items[0].amount).toBe('-2500')
    expect(journal()).toHaveLength(0)
    expect(JSON.stringify(page)).not.toContain('never-return')
    expect(
      db.prepare('SELECT encrypted_credential_ref FROM bank_connections').get()?.encrypted_credential_ref
    ).not.toContain('never-return')
    await review(page.items, exclude)
    await expect(sync(id)).rejects.toThrow()
    expect((await list()).accounts.find((a) => a.connection)).toMatchObject({
      failed: 1,
      last: page.accounts.find((a) => a.connection)?.last,
    })
    pages.push(feed())
    await sync(id)
    expect((await list({ status: 'excluded' })).total).toBe(1)
    await run({ action: 'disconnect', id })
    expect((await list({ status: 'all' })).total).toBe(1)
  })
  it('FR-TXN-013 pending settlement preserves history, blocks posting and replay', async () => {
    const id = await connect()
    pages.push(feed([{ ...transaction, pending: true, amount: 24 }]))
    await sync(id)
    await map((await list()).items[0].account)
    expect((await review((await list()).items, categorize()))[0].error).toBeTruthy()
    const next = {
      ...feed([{ ...transaction, transaction_id: 'settlement', pending_transaction_id: 'T' }]),
      removed: [{ transaction_id: 'T' }],
    }
    pages.push(next, next)
    await sync(id)
    await sync(id)
    const rows = (await list()).items
    expect(rows).toHaveLength(1)
    expect((await details(rows[0])).history.map((h) => h.amount)).toContain('-2400')
    expect(rows[0].amount).toBe('-2500')
    expect(journal()).toHaveLength(0)
  })
  it.each(['posted', 'matched'])(
    'FR-TXN-010/011/013 preserves %s evidence after modification and removal',
    async (state) => {
      const id = await connect()
      pages.push(feed())
      await sync(id)
      await map((await list()).items[0].account)
      const r = (await list()).items[0]
      await review([r], categorize())
      if (state === 'matched') {
        const linked = (await details(r)).item
        await review([linked], { kind: 'retire', reason: 'Verify' })
        await review([(await details(r)).item], { kind: 'match', line: linked.line! })
      }
      const original = journal()
      for (const change of [
        { modified: [{ ...transaction, amount: 26 }] },
        { removed: [{ transaction_id: 'T' }] },
      ]) {
        pages.push({ ...feed([]), ...change })
        await sync(id)
        const flagged = (await list({ status: 'discrepancies' })).items
        expect(flagged).toHaveLength(1)
        expect(flagged[0]).toMatchObject({ state, linked: 1, entry: original[0].id, amount: '-2600' })
        expect((await review(flagged, categorize()))[0].error).toBeTruthy()
        expect(journal()).toEqual(original)
      }
      expect((await details(r)).history.map((h) => h.status)).toEqual(['settled', 'settled', 'removed'])
    }
  )
  it('FR-TXN-010/015 shared queue, cross-source duplicate dismissal survives replay', async () => {
    const id = await connect()
    pages.push(feed(), feed())
    await sync(id)
    account = (await list()).items[0].account
    await csv(expense)
    const rows = (await list()).items
    expect(rows).toHaveLength(2)
    expect((await details(rows[0])).duplicates[0].id).toBe(rows[1].id)
    await review([rows[0]], { kind: 'distinct', other: target(rows[1]) })
    await sync(id)
    await csv(expense)
    expect((await list()).items.map((r) => r.duplicates)).toEqual([[], []])
    expect(journal()).toHaveLength(0)
  })
})
