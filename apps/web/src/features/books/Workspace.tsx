import { Banking } from '../banking/Banking.tsx'
import { JournalPage } from '../journal/JournalPage.tsx'
import { useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router'
import { types, type Books } from '../../../../../packages/shared/src/accounts.ts'
import { post, type User } from '../../api/session.ts'
import { Chart } from './Chart.tsx'

const events: Record<string, string> = {
  'organization.created': 'Business created', 'chart.initialized': 'Starter accounts created',
  'account.create': 'Account added', 'account.edit': 'Account updated',
  'account.activate': 'Account reactivated', 'account.deactivate': 'Account deactivated',
  'account.delete': 'Account deleted',
}
const colors = ['#257564', '#ecad64', '#a3c2f4', '#99c396', '#ac95c9']

function Dashboard({ books }: { books: Books }) {
  const { business, accounts, activity } = books
  const counts = types.map(type => accounts.filter(a => a.type === type).length)
  let start = 0
  const segments = counts.map((count, i) => {
    const offset = start
    start += 100 * count / accounts.length
    return colors[i] + ' ' + offset + '% ' + start + '%'
  })
  const date = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: business.timezone })
  const month = new Date(2026, business.month - 1).toLocaleString('en', { month: 'long' })
  return <>
    <div className="heading"><h1>Dashboard</h1><Link className="button" to="/accounts">Manage accounts →</Link></div>
    <div className="summary">
      <div><span>Active accounts</span><strong>{accounts.filter(a => a.active).length}</strong></div>
      <div><span>Accounting basis</span><strong>{business.basis}</strong></div>
      <div><span>Currency</span><strong>{business.currency}</strong></div>
      <div><span>Fiscal year starts</span><strong>{month}</strong></div>
    </div>
    <div className="overview">
      <article><h2>Accounts by type</h2>
        <div className="distribution">
          <div className="ring" aria-hidden="true" style={{background: 'conic-gradient(' + segments.join(',') + ')'}}>
            <div><strong>{accounts.length}</strong> Total</div>
          </div>
          <div>{types.map((type, i) => <Link key={type} to={'/accounts?type=' + type}>
            <i style={{background:colors[i]}}/>{type}<b>{counts[i]}</b>
          </Link>)}</div>
        </div>
      </article>
      <article><h2>Recent activity</h2>
        {activity.map((event, i) => <div key={i} className="event">
          <div>{events[event.action] ?? event.action}{event.label && <small>{event.label}</small>}</div>
          <time dateTime={event.date}>{date.format(new Date(event.date))}</time>
        </div>)}
        {!activity.length && <p>No recent changes.</p>}
      </article>
    </div>
  </>
}

export function Workspace({ user, books }: { user: User, books: Books }) {
  const { pathname, state } = useLocation()
  const navigate = useNavigate()
  const [error, setError] = useState(false)
  async function signOut() {
    const response = await post('auth/sign-out', {}).catch(() => null)
    if (response?.ok) await navigate('/login', { replace:true })
    else setError(true)
  }
  return <div className="workspace">
    <aside>
      <header><svg width="30" height="30" viewBox="0 0 34 34" aria-hidden="true">
        <path fill="#d8f4bf" d="M2 5l14 4v21L2 26zm16 4L32 5v21l-14 4z"/>
        <path stroke="#185748" strokeWidth="2" d="M21 15l11-3m-11 9l11-3"/>
      </svg>FreeBooks</header>
      <nav>
        <NavLink to="/" end>Dashboard</NavLink>
        <NavLink to="/journal">Journal</NavLink>
        <NavLink to="/banking">Banking</NavLink>
        <NavLink to="/accounts">Chart of accounts</NavLink>
      </nav>
      <div className="profile"><strong>{user.name}</strong>
        <Link to="/password">Change password</Link>
        <button onClick={signOut}>Sign out</button>
        {error && <div role="alert">Unable to sign out. Try again.</div>}
      </div>
    </aside>
    <main className="content">
      <div className="company">{books.business.name}<span>{books.business.timezone}</span></div>
      {state?.message && <p role="status">{state.message}</p>}
      {pathname === '/banking' ? <Banking books={books} key={books.id}/> : pathname === '/journal' ? <JournalPage books={books} /> : pathname === '/accounts' ? <Chart books={books} /> : <Dashboard books={books} />}
    </main>
  </div>
}
