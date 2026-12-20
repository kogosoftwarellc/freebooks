import { useState, type FormEvent } from 'react'
import { useRevalidator } from 'react-router'
import { starterAccounts, type SetupCommand, type SetupState } from '../../../../../packages/shared/src/setup.ts'
import { post } from '../../api/session.ts'

const months = Array.from({ length: 12 }, (_, month) =>
  new Date(2026, month, 1).toLocaleString('en', { month: 'long' }))
const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone
const zones = [...new Set(['UTC', localZone, ...Intl.supportedValuesOf('timeZone')])].sort()
const currencies = Intl.supportedValuesOf('currency')

export function BusinessSetup({ setup }: { setup: SetupState }) {
  const { revalidate } = useRevalidator()
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [basis, setBasis] = useState('cash')

  async function save(command: SetupCommand) {
    setSaving(true)
    setError('')
    try {
      const response = await post('first-run', command)
      if ([401, 403, 409].includes(response.status)) {
        await revalidate()
        return
      }
      if (!response.ok) {
        setError(response.status === 400 ? 'Check the business settings and try again.' : 'Unable to save. Please retry.')
        return
      }
      await revalidate()
    } catch {
      setError('Connection lost. Retry to confirm your setup.')
    } finally {
      setSaving(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const name = String(fields.get('name')).trim()
    if (!name) return setError('Enter your business name.')
    void save({ step: 'organization', business: {
      name, currency: String(fields.get('currency')), timezone: String(fields.get('timezone')),
      month: Number(fields.get('month')), basis: basis === 'cash' ? 'cash' : 'accrual',
    } })
  }

  if (setup.stage === 'organization') return <>
    <div className="step">Step 1 of 2 · Business settings</div>
    <h1>Set up your books</h1>
    <p>Check these details before saving. Your next step is to review the starter accounts.</p>
    <form onSubmit={submit}>
      <label>Business name<input name="name" autoComplete="organization" maxLength={150} required /></label>
      <label>Time zone<select name="timezone" defaultValue={localZone}>
        {zones.map(zone => <option key={zone}>{zone}</option>)}
      </select></label>
      <div className="pair">
        <label>Currency<select name="currency" defaultValue="USD">
          {currencies.map(currency => <option key={currency}>{currency}</option>)}
        </select></label>
        <label>Fiscal year starts<select name="month" defaultValue="1">
          {months.map((month, i) => <option key={month} value={i + 1}>{month}</option>)}
        </select></label>
      </div>
      <label htmlFor="basis">Accounting basis
        <select id="basis" value={basis} onChange={event => setBasis(event.target.value)}>
          <option value="cash">Cash</option><option value="accrual">Accrual</option>
        </select>
        <small>{basis === 'cash' ? 'Record service revenue as payments arrive.' : 'Record service revenue when invoices are issued.'}</small>
      </label>
      {error && <div role="alert">{error}</div>}
      <button disabled={saving}>{saving ? 'Saving…' : 'Save and review accounts'}</button>
    </form>
  </>

  const { business, stage } = setup
  const review = stage === 'chart'
  const accounts = review ? starterAccounts : setup.accounts
  return <>
    <div className="step">{review ? 'Step 2 of 2 · Review accounts' : 'Business setup complete'}</div>
    <h1>{business.name}</h1>
    <p>{business.currency} · {business.basis === 'cash' ? 'Cash' : 'Accrual'} basis · {business.timezone}<br/>
      Fiscal year starts in {months[business.month - 1]}</p>
    <h2>Chart of accounts</h2>
    <ul className="chart">{accounts.map(item => <li key={item.code}>
      <span>{item.code}</span> {item.name} <small>{item.type}</small>
    </li>)}</ul>
    {review && <>
      <p>All accounts will start at zero.</p>
      {error && <div role="alert">{error}</div>}
      <button disabled={saving} onClick={() => save({ step: 'chart', id: setup.id })}>
        {saving ? 'Creating…' : 'Create accounts and finish'}
      </button>
    </>}
  </>
}
