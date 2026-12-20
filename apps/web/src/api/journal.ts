import type { Journal, JournalCommand, Receipt } from '../../../../packages/shared/src/journal.ts'

const path = (org: string) => '/api/organizations/' + org + '/journal'
export async function readJournal(org: string): Promise<Journal> {
  const response = await fetch(path(org))
  if (!response.ok) throw new Error('Journal unavailable')
  return response.json()
}

export async function postJournal(org: string, command: JournalCommand): Promise<Receipt> {
  const response = await fetch(path(org), {
    method:'POST', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify(command),
  })
  if (!response.ok) {
    const error = await response.json().catch(() => null)
    throw new Error(error?.message ?? (response.status === 401 ? 'Sign in again.' : 'Could not confirm the posting. Check the journal before changing the request.'))
  }
  return response.json()
}
