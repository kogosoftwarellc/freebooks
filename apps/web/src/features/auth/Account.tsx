import { BusinessSetup } from '../setup/BusinessSetup.tsx'
import { useState, useEffect, type FormEvent, type ReactNode } from 'react'
import { Link, useLoaderData, useLocation, useNavigate, useRevalidator } from 'react-router'
import { post, type User } from '../../api/session.ts'

import { Workspace } from '../books/Workspace.tsx'
import type { Books } from '../../../../../packages/shared/src/accounts.ts'

export function Frame({ children }: { children: ReactNode }) {
  return <main>
    <header><svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
      <rect width="34" height="34" rx="9" fill="#185748"/>
      <path fill="#eff9d6" d="M6 8l10 3v16L6 24zm12 3L28 8v16l-10 3z"/>
      <path stroke="#185748" strokeWidth="2" d="M21 15l7-2m-7 7l7-2"/>
    </svg>FreeBooks</header>
    <section>{children}</section>
  </main>
}

export function Account() {
  const user = useLoaderData<(User & { books?: Books }) | null>()
  const { pathname } = useLocation()
  const { revalidate } = useRevalidator()
  useEffect(() => {
    if (!user) return
    const refresh = () => void revalidate()
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [user, revalidate])
  if (user?.books) return <Workspace user={user} books={user.books} />
  return <Frame><Form key={pathname} path={pathname} user={user} /></Frame>
}

function Form({ path, user }: { path: string, user: User | null }) {
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [code, setCode] = useState('')
  const { state } = useLocation()
  const setup = path === '/setup'
  const recover = path === '/recover'
  const change = path === '/password'
  const home = path === '/'
  const title = home ? 'Your account' : setup ? 'Create your account' :
    recover ? 'Reset your password' : change ? 'Change password' : 'Welcome back'
  const action = home ? 'Sign out' : setup ? 'Create account' :
    recover ? 'Reset password' : change ? 'Save password' : 'Sign in'

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const field = (name: string) => String(data.get(name) ?? '')
    const email = field('email').trim()
    const password = field('password')
    setBusy(true)
    setError('')
    try {
      const result = home ? await post('auth/sign-out', {}) :
        setup ? await post('setup', { email, password, name: field('name') }) :
        change ? await post('auth/change-password', { currentPassword: field('currentPassword'), newPassword: password, revokeOtherSessions: true }) :
        recover ? await post('recover', { email, password, code: field('code') }) :
        await post('auth/sign-in/email', { email, password })
      if (!result.ok) {
        if (result.status === 409) return await navigate('/login', { replace: true })
        setError(result.status === 429 ? 'Too many attempts. Try again later.' :
          result.status >= 500 || home ? 'Request failed. Please try again.' :
          setup ? 'Check your name, email address and password.' :
          change ? 'Check your current password and try again.' :
          recover ? 'Check your email address and single-use recovery code.' :
          'Incorrect email address or password.')
        return
      }
      if (setup) {
        setCode((await result.json()).code)
        return
      }
      await navigate(home || recover ? '/login' : '/', {
        replace: true,
        state: { message: change || recover ? 'Password updated.' : '' },
      })
    } catch {
      setError('Unable to connect. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  if (code) return <>
    <h1>Save your recovery code</h1>
    <p>Keep this single-use code somewhere safe. You’ll need it if you forget your password. It’s shown only once.</p>
    <code>{code}</code>
    <Link className="button" replace to="/login">Continue to sign in</Link>
  </>

  return <>
    {home && user?.setup ? <BusinessSetup setup={user.setup} /> : <h1>{title}</h1>}
    {home && <p className="identity"><strong>{user?.name}</strong><br/>{user?.email}</p>}
    {setup && <p>The first account administers this FreeBooks instance.</p>}
    {path === '/login' && <p>Sign in to your FreeBooks account.</p>}
    {state?.message && <p role="status">{state.message}</p>}
    <form className={home ? "logout" : undefined} onSubmit={submit}>
      {setup && <label>Full name<input name="name" autoComplete="name" required maxLength={100} /></label>}
      {!home && !change && <label>Email address<input type="email" name="email" autoComplete="username" required maxLength={254}/></label>}
      {recover && <label>Recovery code<input name="code" required autoComplete="off" spellCheck={false}/></label>}
      {change && <label>Current password<input name="currentPassword" type="password" required autoComplete="current-password"/></label>}
      {!home && <div><label htmlFor="password">{change || recover ? 'New password' : 'Password'}</label>
        <input id="password" aria-describedby={path !== '/login' ? 'hint' : undefined} type="password" name="password" required minLength={8} maxLength={128}
          autoComplete={path === '/login' ? 'current-password' : 'new-password'}/>
        {path !== '/login' && <small id="hint">Use 8 to 128 characters.</small>}
      </div>}
      {error && <div role="alert">{error}</div>}
      <button disabled={busy}>{busy ? 'Please wait…' : action}</button>
    </form>
    <footer>
      {home && <Link to="/password">Change password</Link>}
      {change && <Link to="/">Back to account</Link>}
      {recover && <Link to="/login">Back to sign in</Link>}
      {path === '/login' && <Link to="/recover">Forgot password?</Link>}
    </footer>
  </>
}
