import type { AccountCommand, Books } from '../../../../packages/shared/src/accounts.ts'

export async function getBooks(id: string): Promise<Books> {
  const response = await fetch('/api/organizations/' + id + '/accounts')
  if (!response.ok) throw new Error('Books unavailable')
  return response.json()
}

export async function changeAccount(id: string, command: AccountCommand) {
  const response = await fetch('/api/organizations/' + id + '/accounts', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(command),
  })
  if (response.ok) return null
  if (response.status === 401 || response.status === 403) return 'Access changed. Refresh and sign in again.'
  const error = await response.json().catch(() => null)
  return error?.message ?? 'Check your account details and try again.'
}
