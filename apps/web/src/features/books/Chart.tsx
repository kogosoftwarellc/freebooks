import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useRevalidator, useSearchParams } from 'react-router'
import { types, type AccountCommand, type Books, type Fields, type LedgerAccount } from '../../../../../packages/shared/src/accounts.ts'
import { changeAccount } from '../../api/books.ts'

type Editor = { action: 'create' } | { action: 'edit' | 'delete' | 'activate' | 'deactivate', account: LedgerAccount }
const labels = { create: 'Add account', edit: 'Save changes', delete: 'Delete', activate: 'Reactivate', deactivate: 'Deactivate' }

export function Chart({ books }: { books: Books }) {
  const { accounts, writable } = books
  const [params, setParams] = useSearchParams()
  const type = params.get('type') ?? ''
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [editor, setEditor] = useState<Editor>()
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const { revalidate } = useRevalidator()
  const selected = editor && 'account' in editor ? editor.account : null
  const locked = selected?.posted || selected?.starter
  const byId = new Map(accounts.map(a => [a.id, a]))
  const filtered = accounts.filter(a => (!type || type === a.type) &&
    (!status || a.active === (status === 'active')) &&
    (a.code + ' ' + a.name).toLowerCase().includes(query.toLowerCase().trim()))
  useEffect(() => {
    if (editor) dialog.current?.showModal()
  }, [editor])
  function open(value: Editor) {
    setError('')
    setNotice('')
    setEditor(value)
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editor || busy) return
    const data = new FormData(event.currentTarget)
    const field = (key: string) => String(data.get(key) ?? '').trim()
    const fields: Fields = {
      name: field('name'), code: field('code'), parentId: field('parent') || null,
      type: locked ? selected.type : field('type') as Fields['type'],
    }
    const command: AccountCommand = editor.action === 'create' ? { action:'create', fields } :
      editor.action === 'edit' ? { action:'edit', fields, id:editor.account.id } :
      { action: editor.action, id: editor.account.id }
    setBusy(true)
    try {
      const message = await changeAccount(books.id, command)
      if (message) return setError(message)
      await revalidate()
      dialog.current?.close()
      setNotice(editor.action === 'delete' ? 'Account deleted.' : 'Account saved.')
      setQuery('')
      setStatus('')
      if (type) setParams({})
    } catch {
      setError('Unable to confirm the change. Refresh before retrying.')
    } finally {
      setBusy(false)
    }
  }
  return <>
    <div className="heading"><h1>Chart of accounts</h1>
      {writable && <button onClick={() => open({action:'create'})}>Add account</button>}
    </div>
    <article>
      <div className="filters">
        <input type="search" placeholder="Search by name or code" aria-label="Search accounts" value={query} onChange={e => setQuery(e.target.value)}/>
        <select aria-label="Filter by type" value={type} onChange={e => setParams(e.target.value ? {type:e.target.value} : {})}>
          <option value="">All types</option>{types.map(t => <option key={t}>{t}</option>)}
        </select>
        <select aria-label="Filter by status" value={status} onChange={e => setStatus(e.target.value)}>
          <option value="">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option>
        </select>
      </div>
      {notice && <p role="status">{notice}</p>}
      <div className="scroll"><table>
        <thead><tr><th>Code</th><th>Account name</th><th>Type</th><th>Status</th>{writable && <th>Actions</th>}</tr></thead>
        <tbody>{filtered.map(a => <tr key={a.id}>
          <td>{a.code}</td><td><strong>{a.name}</strong>{a.parentId && <small>Under {byId.get(a.parentId)?.name}</small>}</td>
          <td className="kind">{a.type}</td><td><span className={a.active ? 'enabled' : 'disabled'}>{a.active ? 'Active' : 'Inactive'}</span></td>
          {writable && <td><div className="actions">
            <button onClick={() => open({action:'edit',account:a})}>Edit</button>
            <button onClick={() => open({action:a.active ? 'deactivate' : 'activate',account:a})}>{a.active ? 'Deactivate' : 'Reactivate'}</button>
            {!a.posted && !a.starter && <button className="danger" onClick={() => open({action:'delete',account:a})}>Delete</button>}
          </div></td>}
        </tr>)}</tbody>
      </table></div>
      {!filtered.length && <p>No accounts match your filters.</p>}
    </article>
    <dialog ref={dialog} aria-labelledby="edit-title" onClose={() => setEditor(undefined)} onCancel={e => { if (busy) e.preventDefault() }}>
      {editor && <form onSubmit={submit}>
        <h2 id="edit-title">{editor.action === 'edit' ? 'Edit account' : labels[editor.action]}</h2>
        {editor.action === 'create' || editor.action === 'edit' ? <>
          <label>Account code<input name="code" required maxLength={64} defaultValue={selected?.code}/></label>
          <label>Account name<input name="name" required maxLength={150} defaultValue={selected?.name}/></label>
          <label>Account type<select name="type" disabled={locked} defaultValue={selected?.type ?? (type || 'asset')}>
            {types.map(t => <option key={t}>{t}</option>)}
          </select></label>
          {locked && <small>Starter accounts and accounts with postings keep their original type.</small>}
          <label>Parent account<select name="parent" defaultValue={selected?.parentId ?? ''}>
            <option value="">No parent</option>
            {accounts.filter(a => a.id !== selected?.id).map(a => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}
          </select></label>
        </> : <p>{labels[editor.action]} <strong>{selected?.name}</strong>?
          {editor.action === 'delete' && ' This is permanent.'}
          {editor.action === 'deactivate' && ' Historical postings will stay in your books.'}</p>}
        {error && <div role="alert">{error}</div>}
        <div className="pair">
          <button type="button" disabled={busy} className="secondary" onClick={() => dialog.current?.close()}>Cancel</button>
          <button disabled={busy} className={editor.action === 'delete' ? 'remove' : ''}>{labels[editor.action]}</button>
        </div>
      </form>}
    </dialog>
  </>
}
