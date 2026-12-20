import { useState, type FormEvent } from 'react'
import { useLoaderData, useRevalidator } from 'react-router'
import type { Books } from '../../../../../packages/shared/src/accounts.ts'
import { decimal, minorUnits, type Draft, type Entry, type Journal, type JournalCommand, type Line } from '../../../../../packages/shared/src/journal.ts'
import { postJournal } from '../../api/journal.ts'
import './journal.css'

type Mode = { action:'post' } | { action:'reverse' | 'replace', entry:Entry }
type Row = { accountId:string, side:Line['side'], amount:string }
const empty = (side:Line['side']): Row => ({accountId:'',side,amount:''})

export function JournalPage({ books }: { books:Books }) {
  const { journal } = useLoaderData<{ journal:Journal }>()
  const [mode,setMode] = useState<Mode>()
  const [notice,setNotice] = useState('')
  const { revalidate } = useRevalidator()
  const labels = new Map(books.accounts.map(a => [a.id, a.code + ' · ' + a.name]))
  const numbers = new Map(journal.entries.map((entry,i) => [entry.id, journal.entries.length-i]))
  function start(next:Mode) {
    setNotice('')
    setMode(next)
    window.scrollTo(0,0)
  }
  async function saved() {
    await revalidate()
    setMode(undefined)
    setNotice('Journal updated.')
  }
  return <div className="journal">
    <div className="heading"><h1>Journal</h1>
      {books.writable && !mode && <button onClick={() => start({action:'post'})}>New entry</button>}
    </div>
    {notice && <p role="status">{notice}</p>}
    {mode && <Editor {...{books,journal,mode,saved}} cancel={() => setMode(undefined)} />}
    {!mode && !journal.entries.length && <article><h2>No journal entries yet</h2>
      <p>Posted entries and their corrections will appear here.</p></article>}
    {!mode && journal.entries.map(entry => <article key={entry.id} id={'entry-'+entry.id}>
      <div className="entryhead"><h2>{entry.description}</h2><span>{entry.kind} · {entry.date}</span></div>
      <small>Posted by {entry.actor} · {new Date(entry.postedAt).toLocaleString(undefined,{timeZone:books.business.timezone})} · {books.business.timezone}</small>
      {entry.originalId && <p><a href={'#entry-'+entry.originalId}>Original entry ({numbers.get(entry.originalId)})</a> · {entry.reason}</p>}
      {entry.reversalId && <p><a href={'#entry-'+entry.reversalId}>Reversal</a>
        {entry.replacementId && <> · <a href={'#entry-'+entry.replacementId}>Replacement</a></>} · {entry.correctionReason}</p>}
      <div className="columns"><b>Account</b><b>Debit</b><b>Credit</b></div>
      {entry.lines.map((line,i) => <div className="columns" key={i}>
        <span>{labels.get(line.accountId)}</span>
        {['debit','credit'].map(side => <span key={side}>{line.side === side ? decimal(BigInt(line.amountMinor), journal.exponent) : '—'}</span>)}
      </div>)}
      <div className="entryhead">
        <small>{books.business.currency}</small>
        {books.writable && ['manual','replacement'].includes(entry.kind) && !entry.reversalId &&
          <div className="actions">
            <button onClick={() => start({action:'reverse',entry})}>Reverse</button>
            <button onClick={() => start({action:'replace',entry})}>Correct</button>
          </div>}
      </div>
    </article>)}
  </div>
}

function Editor({books,journal,mode,cancel,saved}: {
  books:Books, journal:Journal, mode:Mode, cancel:()=>void, saved:()=>Promise<void>
}) {
  const original = mode.action === 'post' ? null : mode.entry
  const { currency, timezone } = books.business
  const { exponent, lockedThrough } = journal
  const [key] = useState(() => crypto.randomUUID())
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [rows,setRows] = useState<Row[]>(() => original?.lines.map(line => ({
    accountId:line.accountId, side:line.side, amount:decimal(BigInt(line.amountMinor),exponent),
  })) ?? [empty('debit'),empty('credit')])
  const today = new Intl.DateTimeFormat('sv-SE',{timeZone:timezone}).format(new Date())
  const [date,setDate] = useState(original?.date ?? today)
  const reversing = mode.action === 'reverse'
  const active = books.accounts.filter(a => a.active)
  const inactive = original?.lines.some(l => !active.some(a => a.id === l.accountId))
  const lines: Line[] = rows.map(row => ({
    accountId:row.accountId, side:row.side, amountMinor:(minorUnits(row.amount,exponent) ?? 0n).toString(),
  }))
  function total(side:Line['side']) {
    return lines.reduce((sum,line) => line.side === side ? sum + BigInt(line.amountMinor) : sum,0n)
  }
  const debit = total('debit')
  const credit = total('credit')
  const locked = !!lockedThrough && date <= lockedThrough
  function update(index:number, patch:Partial<Row>) {
    setRows(rows.map((row,i) => i === index ? {...row,...patch} : row))
    setError('')
  }
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || locked || inactive) return
    if (lines.some(l => l.amountMinor === '0')) return setError('Enter a valid positive amount on each line.')
    if (debit !== credit) return setError('Balance debits and credits before posting.')
    const data = new FormData(event.currentTarget)
    const draft:Draft = { description:String(data.get('description') ?? '').trim(),lines }
    const common = { key,date,currency }
    const command:JournalCommand = original ? {
      ...common,action:'correct', originalId:original.id,reason:String(data.get('reason')).trim(),
      replacement:reversing ? undefined : draft,
    } : { ...common,action:'post',entry:draft }
    setBusy(true)
    try {
      await postJournal(books.id,command)
      await saved()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Check your journal and retry.')
    } finally { setBusy(false) }
  }
  return <article>
    <h2>{original ? (reversing ? 'Reverse entry' : 'Reverse and replace') : 'New entry'}</h2>
    {original && <p>The original entry “{original.description}” dated {original.date} will stay in your books. Its debits and credits will be reversed{!reversing && ' before the replacement is posted'}.</p>}
    <form onSubmit={submit}>
      <label>Effective date<input type="date" required min={original?.date} value={date} onChange={e => setDate(e.target.value)}/></label>
      {locked && <div role="alert">Books are locked through {lockedThrough}. Choose a later date.</div>}
      {inactive && <div role="alert">Corrections involving inactive accounts are unavailable.</div>}
      {original && <label>Reason<input name="reason" required maxLength={250} pattern=".*\S.*"/></label>}
      {!reversing && <label>Description<input name="description" required maxLength={300} pattern=".*\S.*" defaultValue={original?.description}/></label>}
      {reversing ? rows.map((row,i) => <div key={i}>
        {books.accounts.find(a => a.id === row.accountId)?.name} · {row.side === 'debit' ? 'Credit' : 'Debit'} {row.amount} {currency}
      </div>) : <>
        {rows.map((row,i) => <div className="line" key={i}>
          <label>Account {i+1}<select required value={row.accountId} onChange={e => update(i,{accountId:e.target.value})}>
            <option value="">Choose account</option>
            {active.map(a => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}
          </select></label>
          <label>Side {i+1}<select value={row.side} onChange={e => update(i,{side:e.target.value as Line['side']})}>
            <option value="debit">Debit</option><option value="credit">Credit</option>
          </select></label>
          <label>Amount {i+1}<input required inputMode="decimal" maxLength={30} value={row.amount} onChange={e => update(i,{amount:e.target.value})}/>
            {row.amount && lines[i].amountMinor === '0' && <small>Use a positive amount with at most {exponent} decimal places.</small>}
          </label>
          {rows.length > 2 && <button type="button" aria-label={'Remove line '+(i+1)} onClick={() => setRows(rows.filter((_,j) => j!==i))}>×</button>}
        </div>)}
        <div className="actions"><button type="button" onClick={() => setRows([...rows,empty(debit > credit ? 'credit':'debit')])}>+ Add line</button></div>
        <div aria-live="polite" className="totals">
          <span>Debits {decimal(debit,exponent)}</span><span>Credits {decimal(credit,exponent)}</span>
          <strong>Difference {decimal(debit-credit,exponent)} {currency}</strong>
        </div>
      </>}
      {error && <div role="alert">{error}</div>}
      <div className="pair">
        <button type="button" className="secondary" disabled={busy} onClick={cancel}>Cancel</button>
        <button disabled={busy || locked || inactive}>{original ? (reversing ? 'Post reversal' : 'Post correction') : 'Post entry'}</button>
      </div>
    </form>
  </article>
}
