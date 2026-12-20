import { useState } from 'react'
import type { Mapping, Preview } from '../../../../../packages/shared/src/banking.ts'
import type { Context } from './Banking.tsx'
export function Csv({ page, books, amount, run, call, done }: Context & { done: (id: string) => void }) {
  const [file, setFile] = useState(''),
    [headers, setHeaders] = useState<string[]>([]),
    [preview, setPreview] = useState<{ account: string; mapping: Mapping; rows: Preview[] }>()
  return (
    <article>
      <h2>Import CSV</h2>
      <p>
        Use YYYY-MM-DD dates and signed amounts in {books.business.currency}. Withdrawals are negative. Map the
        currency column if present.
      </p>
      {!page.accounts.length ? (
        <p>Create a bank account under Accounts first.</p>
      ) : (
        <>
          <label>
            CSV file
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => {
                const f = e.target.files?.[0]
                setPreview(undefined)
                setHeaders([])
                if (f)
                  run(async () => {
                    const file = await f.text()
                    setHeaders((await call({ action: 'headers', file })).headers!)
                    setFile(file)
                  })
              }}
            />
          </label>
          {!!headers.length && (
            <form
              className="bankFilters"
              onChange={() => setPreview(undefined)}
              onSubmit={(e) => {
                e.preventDefault()
                const form = new FormData(e.currentTarget),
                  account = String(form.get('account'))
                form.delete('account')
                const mapping = Object.fromEntries(
                  [...form].filter(([, v]) => v !== '').map(([k, v]) => [k, Number(v)])
                ) as Mapping
                run(async () =>
                  setPreview({
                    account,
                    mapping,
                    rows: (await call({ action: 'preview', file, mapping })).preview!,
                  })
                )
              }}
            >
              <label>
                Bank account
                <select name="account" required>
                  {page.accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
              {['date', 'description', 'amount', 'payee', 'currency', 'external'].map((k, i) => {
                const index = headers.findIndex((h) => h.trim().toLowerCase() === k)
                return (
                  <label key={k} className="kind">
                    {k}
                    <select name={k} defaultValue={index < 0 ? '' : index} required={i < 3}>
                      <option value="">{i < 3 ? 'Choose column' : 'Optional'}</option>
                      {headers.map((h, i) => (
                        <option key={i} value={i}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </label>
                )
              })}
              <button>Preview rows</button>
            </form>
          )}
          {preview && (
            <>
              <h3>{preview.rows.length} rows</h3>
              <div className="scroll">
                {preview.rows.map((r) => (
                  <p key={r.position}>
                    {r.position} · {r.date} · {r.description} · {r.payee} · {r.external} ·{' '}
                    {r.error ? <strong role="alert">{r.error}</strong> : amount(r.amount)}
                  </p>
                ))}
              </div>
              <button
                disabled={preview.rows.some((r) => !!r.error)}
                onClick={() =>
                  run(async () => {
                    await call({ action: 'import', account: preview.account, mapping: preview.mapping, file })
                    done(preview.account)
                  })
                }
              >
                Confirm import
              </button>
            </>
          )}
        </>
      )}
    </article>
  )
}
