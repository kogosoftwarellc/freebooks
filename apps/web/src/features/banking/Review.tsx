import { useState } from 'react'
import { eligible, target, type Row, type Details } from '../../../../../packages/shared/src/banking.ts'
import type { Review as Request } from '../../../../../packages/shared/src/bank-api.ts'
import type { Context } from './Banking.tsx'
export function Review({
  books,
  rows,
  details,
  amount,
  run,
  call,
  refresh,
  account,
}: Context & { rows: Row[]; details?: Details }) {
  const [preview, setPreview] = useState<Request>(),
    [results, setResults] = useState<{ id: string; error: string | null }[]>()
  const first = rows[0],
    available = rows.some((r) => eligible(r) && !r.priorPosting)
  if (results)
    return (
      <div role="status">
        {results.map((result, i) => (
          <p key={result.id}>
            {rows[i].description} · {result.error ?? 'Saved'}
          </p>
        ))}
        <button onClick={refresh}>Return to updated list</button>
      </div>
    )
  if (preview) {
    const d = preview.decision
    return (
      <div>
        <h3>Confirm {d.kind}</h3>
        {rows.map((r) => {
          const skip =
            d.kind === 'categorize'
              ? !eligible(r) ||
                !!r.priorPosting ||
                !books.accounts.some(
                  (a) => a.id === d.category && a.type === (BigInt(r.amount) > 0n ? 'income' : 'expense')
                )
              : d.kind === 'exclude' && r.state !== 'unreviewed'
          return (
            <p key={r.id}>
              {account(r.account)} · {r.date} · {r.description} · {amount(r.amount)} ·{' '}
              {skip ? 'Ineligible — will skip' : 'Eligible for review'}
            </p>
          )
        })}
        <p>
          {'reason' in d
            ? d.reason
            : d.kind === 'categorize'
            ? books.accounts.find((a) => a.id === d.category)?.name
            : d.kind === 'match'
            ? details?.matches.find((m) => m.id === d.line)?.description
            : 'other' in d
            ? [...details!.duplicates, ...details!.transfers]
                .filter((r) => r.id === d.other.id)
                .map((r) => account(r.account) + ' ' + r.date + ' ' + r.description + ' ' + amount(r.amount))
                .join()
            : ''}
        </p>
        {d.kind === 'retire' && (
          <p>The ledger entry stays posted. Review the existing line before matching again.</p>
        )}
        {d.kind === 'transfer' && (
          <p>Posts once on the withdrawal date. Both accounts must be distinct and active.</p>
        )}
        <button onClick={() => run(async () => setResults((await call(preview)).results))}>
          Confirm {d.kind}
        </button>
        <button className="secondary" onClick={() => setPreview(undefined)}>
          Cancel
        </button>
      </div>
    )
  }
  function prepare(decision: Request['decision']) {
    setPreview({ action: 'review', key: crypto.randomUUID(), items: rows.map(target), decision })
  }
  return (
    <div>
      <h3>Review · {rows.length} selected</h3>
      {details?.duplicates.map((r) => (
        <button key={r.id} className="secondary" onClick={() => prepare({ kind: 'distinct', other: target(r) })}>
          Mark distinct from {r.description} ({r.source})
        </button>
      ))}
      {details && first.state === 'excluded' && (
        <button onClick={() => prepare({ kind: 'restore' })}>Restore</button>
      )}
      {details && !first.mapping && <p>Map the bank account under Accounts before posting.</p>}
      {details && !!first.priorPosting && !first.line && (
        <p>This import already created a posting. Match the existing line to restore its link.</p>
      )}
      {details?.matches.map((m) => (
        <button key={m.id} onClick={() => prepare({ kind: 'match', line: m.id })}>
          Match · {m.date} · {m.description} · {m.id.slice(-6)}
        </button>
      ))}
      {!first.priorPosting &&
        details?.transfers
          .filter((r) => !r.priorPosting)
          .map((r) => (
            <button key={r.id} onClick={() => prepare({ kind: 'transfer', other: target(r) })}>
              Transfer · {account(r.account)} · {r.date} · {r.description} · {amount(r.amount)}
            </button>
          ))}
      {available && (
        <>
          <p>
            Check for existing entries and transfers first. Only post ordinary expenses or earned income. Leave
            invoice payments, refunds and uncertain activity in review.
          </p>
          <form
            className="inline"
            onSubmit={(e) => {
              e.preventDefault()
              prepare({ kind: 'categorize', category: String(new FormData(e.currentTarget).get('category')) })
            }}
          >
            <label>
              Category
              <select name="category" required>
                <option value="">Choose category</option>
                {books.accounts
                  .filter(
                    (a) => a.active && rows.some((r) => a.type === (BigInt(r.amount) > 0n ? 'income' : 'expense'))
                  )
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </select>
            </label>
            <button>Review posting</button>
          </form>
        </>
      )}
      {(rows.some((r) => r.state === 'unreviewed') || (details && first.line)) && (
        <form
          className="inline"
          onSubmit={(e) => {
            e.preventDefault()
            prepare({
              kind: details && first.line ? 'retire' : 'exclude',
              reason: String(new FormData(e.currentTarget).get('reason')),
            })
          }}
        >
          <label>
            Reason
            <input name="reason" required maxLength={500} />
          </label>
          <button className="secondary">{details && first.line ? 'Retire match' : 'Exclude'}</button>
        </form>
      )}
    </div>
  )
}
