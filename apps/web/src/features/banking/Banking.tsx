import { useEffect, useState } from 'react'
import type { Books } from '../../../../../packages/shared/src/accounts.ts'
import type { Command, Result } from '../../../../../packages/shared/src/bank-api.ts'
import {
  states,
  changed,
  type Details,
  type Filter,
  type Page,
  type Row,
} from '../../../../../packages/shared/src/banking.ts'
import { decimal } from '../../../../../packages/shared/src/journal.ts'
import { openLink } from '../../../../../packages/banking/src/link.ts'
import { bank } from '../../api/banking.ts'
import { Csv } from './Csv.tsx'
import { Review } from './Review.tsx'
import './banking.css'
export type Context = {
  books: Books
  page: Page
  run: (fn: () => Promise<void>) => void
  call: (c: Command) => Promise<Result>
  refresh: () => void
  amount: (value: string) => string
  account: (id: string) => string
}
export function Banking({ books }: { books: Books }) {
  const [tab, setTab] = useState('Accounts'),
    [filter, setFilter] = useState<Filter>({}),
    [page, setPage] = useState<Page>(),
    [loadError, setLoadError] = useState(''),
    [revision, reload] = useState(0)
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState('')
  const [details, show] = useState<Details>(),
    [selected, select] = useState<Row[]>([])
  const call = (c: Command) => bank(books.id, c)
  function refresh() {
    reload((x) => x + 1)
    select([])
    show(undefined)
  }
  function go(name: string, f: Filter = {}) {
    setTab(name)
    setFilter(f)
    setMessage('')
    setError('')
    refresh()
  }
  const list = (f: Filter) => go('Bank transactions', f)
  useEffect(() => {
    let active = true
    setLoadError('')
    setPage(undefined)
    call({ action: 'list', filter })
      .then((r) => {
        if (active) setPage(r.page)
      })
      .catch((e) => {
        if (active) setLoadError(e.message)
      })
    return () => {
      active = false
    }
  }, [filter, revision])
  async function run(fn: () => Promise<void>) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await fn()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed.')
    } finally {
      setBusy(false)
    }
  }
  if (!page)
    return loadError ? (
      <article>
        <p role="alert">{loadError}</p>
        <button onClick={refresh}>Retry</button>
        <button className="secondary" onClick={() => go(tab)}>
          Clear filters
        </button>
      </article>
    ) : (
      <p role="status">Loading banking…</p>
    )
  const { accounts, items, total, imports } = page
  const account = (id: string) => accounts.find((a) => a.id === id)?.name ?? 'Unknown'
  const amount = (v: string) =>
    (BigInt(v) > 0n ? '+' : '') + decimal(BigInt(v), page.exponent) + ' ' + books.business.currency
  const ctx = { books, page, run, call, refresh, account, amount }
  const num = filter.page ?? 1
  function connect(id?: string) {
    run(async () => {
      if (!id) {
        const token = await openLink((await call({ action: 'link' })).token!)
        id = (await call({ action: 'connect', token })).id
      }
      try {
        await call({ action: 'sync', id: id! })
        setMessage('Refresh complete.')
      } finally {
        refresh()
      }
    })
  }
  const tabs = ['Accounts', 'Bank transactions', ...(books.writable ? ['Import CSV'] : [])]
  function summary(r: Row) {
    return (
      <>
        <span className="kind">{r.state}</span>
        {r.category && <small>{r.category}</small>}
        {r.entry && (
          <small>
            <a href={'/journal#entry-' + r.entry}>Journal entry</a>
          </small>
        )}
        {changed(r) && <strong> ⚠ Discrepancy</strong>}
        {!!r.duplicates.length && <small>Possible duplicate</small>}
      </>
    )
  }
  return (
    <div className="bank">
      <div className="heading">
        <h1>Banking</h1>
        <div className="actions">
          {tabs.map((name) => (
            <button disabled={busy} aria-pressed={tab === name} key={name} onClick={() => go(name)}>
              {name}
            </button>
          ))}
        </div>
      </div>
      {busy && <p role="status">Working…</p>}
      {error && (
        <p role="alert">
          {error} <button onClick={refresh}>Refresh view</button>
        </p>
      )}
      {message && <p role="status">{message}</p>}
      <fieldset disabled={busy}>
        {tab === 'Accounts' ? (
          <>
            <article>
              <h2>Bank accounts</h2>
              {!accounts.length && (
                <p>Create a file-only account to import a CSV, or connect a bank when configured.</p>
              )}
              {page.pendingFeeds.map((c) => (
                <div key={c.id} className="bankRow">
                  <strong>
                    {c.provider} · {c.failed ? 'Refresh failed' : 'Waiting for accounts'}
                  </strong>
                  {books.writable && (
                    <div className="actions">
                      <button onClick={() => connect(c.id)}>Retry</button>
                      <button
                        onClick={() => {
                          if (confirm('Disconnect this feed?'))
                            run(async () => {
                              await call({ action: 'disconnect', id: c.id })
                              refresh()
                            })
                        }}
                      >
                        Disconnect
                      </button>
                    </div>
                  )}
                </div>
              ))}
              {accounts.map((a) => (
                <div className="bankRow" key={a.id}>
                  <div>
                    <strong>
                      {a.name} · {a.currency}
                    </strong>
                    <small>
                      {a.status ?? 'CSV only'} ·{' '}
                      {books.accounts.find((l) => l.id === a.ledger)?.name ?? 'Unmapped'}
                    </small>
                    {a.connection && (
                      <small>
                        Last successful sync ·{' '}
                        {a.last
                          ? new Date(a.last).toLocaleString(undefined, { timeZone: books.business.timezone })
                          : 'Never'}
                      </small>
                    )}
                    {!!a.failed && <p role="alert">Refresh failed. Saved activity is available.</p>}
                    <div className="actions">
                      <button onClick={() => list({ account: a.id })}>{a.count} unreviewed</button>
                      {books.writable && a.connection && a.status === 'connected' && (
                        <>
                          <button onClick={() => connect(a.connection!)}>{a.failed ? 'Retry' : 'Refresh'}</button>
                          <button
                            className="danger"
                            onClick={() => {
                              if (confirm('Disconnect this feed for all linked accounts?'))
                                run(async () => {
                                  await call({ action: 'disconnect', id: a.connection! })
                                  refresh()
                                })
                            }}
                          >
                            Disconnect
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  {books.writable && (
                    <form
                      className="inline"
                      onSubmit={(e) => {
                        e.preventDefault()
                        const ledger = String(new FormData(e.currentTarget).get('ledger'))
                        run(async () => {
                          await call({
                            action: 'map',
                            account: a.id,
                            ledger,
                            previous: a.mapping,
                            key: crypto.randomUUID(),
                          })
                          refresh()
                        })
                      }}
                    >
                      <label>
                        Map {a.name} to
                        <select name="ledger" defaultValue={a.ledger ?? ''} required>
                          <option value="">Choose asset</option>
                          {books.accounts
                            .filter((l) => l.active && l.type === 'asset')
                            .map((l) => (
                              <option key={l.id} value={l.id}>
                                {l.code} · {l.name}
                              </option>
                            ))}
                        </select>
                      </label>
                      <button>Save mapping</button>
                    </form>
                  )}
                </div>
              ))}
            </article>
            {books.writable && (
              <article>
                <h2>Add account</h2>
                <form
                  className="inline"
                  onSubmit={(e) => {
                    e.preventDefault()
                    const name = String(new FormData(e.currentTarget).get('name'))
                    run(async () => {
                      await call({ action: 'create', name, key: crypto.randomUUID() })
                      refresh()
                    })
                  }}
                >
                  <label>
                    Bank account name
                    <input name="name" required maxLength={120} />
                  </label>
                  <button>Create CSV account</button>
                </form>
                {page.configured && (
                  <>
                    <p>
                      {page.environment} · Request up to 90 days of available history. Coverage depends on your
                      bank.
                    </p>
                    <button onClick={() => connect()}>Connect bank</button>
                  </>
                )}
              </article>
            )}
          </>
        ) : tab === 'Import CSV' ? (
          <Csv {...ctx} done={(id) => list({ account: id })} />
        ) : details ? (
          <article>
            <button className="secondary" onClick={() => show(undefined)}>
              Back to results
            </button>
            <h2>{details.item.description}</h2>
            <p>
              {account(details.item.account)} · {details.item.source} · {details.item.payee ?? '—'} ·{' '}
              {amount(details.item.amount)}
            </p>
            {summary(details.item)}{' '}
            {details.item.line && (
              <small>
                Linked line {details.item.line} · revision {details.item.linked}
              </small>
            )}
            {details.item.reason && <p>Exclusion reason · {details.item.reason}</p>}
            <h3>Bank history</h3>
            {details.history.map((r, i) => (
              <p key={i}>
                #{r.revision} · {r.date} · {r.status} · {r.description} · {r.payee} · {amount(r.amount)}
              </p>
            ))}
            <h3>Review history</h3>
            {details.events.map((e, i) => (
              <p key={i}>
                {e.time} · {e.actor} · {e.action} {e.reason}{' '}
                {e.entry && <a href={'/journal#entry-' + e.entry}>Journal line {e.line}</a>}
              </p>
            ))}
            {details.duplicates.map((d) => (
              <p key={d.id}>
                Possible duplicate · {d.source} · {d.description} · {amount(d.amount)}
              </p>
            ))}
            {books.writable && <Review {...ctx} rows={[details.item]} details={details} />}
          </article>
        ) : (
          <article>
            <div className="actions">
              <h2>Bank transactions</h2>
              <button onClick={() => list({ status: 'discrepancies' })}>View discrepancies</button>
            </div>
            <form
              className="bankFilters"
              onSubmit={(e) => {
                e.preventDefault()
                list(Object.fromEntries([...new FormData(e.currentTarget)].filter(([, v]) => v)))
              }}
            >
              <label>
                Payee or description
                <input name="text" defaultValue={filter.text} />
              </label>
              <label>
                Account
                <select name="account" defaultValue={filter.account}>
                  <option value="">All accounts</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Review status
                <select name="status" defaultValue={filter.status}>
                  {states.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              {(['from', 'to', 'min', 'max'] as const).map((k, i) => (
                <label key={k}>
                  {['From', 'To', 'Minimum', 'Maximum'][i]}
                  <input name={k} type={i < 2 ? 'date' : 'text'} defaultValue={filter[k]} />
                </label>
              ))}
              <button>Apply filters</button>
              <button type="button" className="secondary" onClick={() => list({})}>
                Clear filters
              </button>
            </form>
            {!imports ? (
              <p>No imports yet.</p>
            ) : !items.length && num > 1 ? (
              <button onClick={() => list({ ...filter, page: 1 })}>Return to first page</button>
            ) : !total ? (
              <p>
                {!Object.keys(filter).some((k) => k !== 'status') &&
                (filter.status ?? 'unreviewed') === 'unreviewed'
                  ? 'No unreviewed transactions.'
                  : 'No matching results.'}{' '}
                <button onClick={() => list({ status: 'all' })}>Show all</button>
              </p>
            ) : (
              <>
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        {books.writable && <th>Select</th>}
                        <th>Date · Account</th>
                        <th>Description · Payee</th>
                        <th>Amount</th>
                        <th>Source · Bank status</th>
                        <th>Review</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((r) => (
                        <tr key={r.id}>
                          {books.writable && (
                            <td>
                              <input
                                type="checkbox"
                                aria-label={'Select ' + r.description}
                                checked={selected.includes(r)}
                                onChange={(e) =>
                                  select(e.target.checked ? [...selected, r] : selected.filter((x) => x !== r))
                                }
                              />
                            </td>
                          )}
                          <td>
                            {r.date}
                            <small>{account(r.account)}</small>
                          </td>
                          <td>
                            <div className="actions">
                              <button
                                onClick={() =>
                                  run(async () => show((await call({ action: 'details', id: r.id })).details))
                                }
                              >
                                {r.description}
                              </button>
                            </div>
                            <small>{r.payee ?? '—'}</small>
                          </td>
                          <td className="money">{amount(r.amount)}</td>
                          <td>
                            {r.source}
                            <small>{r.status}</small>
                          </td>
                          <td>{summary(r)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="actions">
                  <button disabled={num === 1} onClick={() => list({ ...filter, page: num - 1 })}>
                    Previous
                  </button>
                  Page {num} · {total} results
                  <button disabled={num * 50 >= total} onClick={() => list({ ...filter, page: num + 1 })}>
                    Next
                  </button>
                </div>
                {!!selected.length && <Review key={selected.map((r) => r.id).join()} {...ctx} rows={selected} />}
              </>
            )}
          </article>
        )}
      </fieldset>
    </div>
  )
}
