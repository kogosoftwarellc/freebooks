import { readJournal } from './api/journal.ts'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, redirect, RouterProvider } from 'react-router'
import { currentUser, needsSetup } from './api/session.ts'
import { Account, Frame } from './features/auth/Account.tsx'
import { getBooks } from './api/books.ts'
import './style.css'
import './features/books/books.css'

async function load({ request }: { request: Request }) {
  const path = new URL(request.url).pathname
  if (await needsSetup()) return path === '/setup' ? null : redirect('/setup')
  const user = await currentUser()
  if (user?.organizationId && ['/', '/accounts', '/journal', '/banking'].includes(path)) {
    return { ...user, books: await getBooks(user.organizationId),
      journal: path === '/journal' ? await readJournal(user.organizationId) : undefined }
  }
  if (user) return ['/', '/password'].includes(path) ? user : redirect('/')
  return ['/login', '/recover'].includes(path) ? null : redirect('/login')
}

const router = createBrowserRouter([{
  path: '*',
  loader: load,
  element: <Account />,
  hydrateFallbackElement: <Frame>Opening FreeBooks…</Frame>,
  errorElement: <Frame><h1>Connection interrupted</h1><a href="/">Try again</a></Frame>,
}])

createRoot(document.getElementById('root')!).render(<RouterProvider router={router} />)
