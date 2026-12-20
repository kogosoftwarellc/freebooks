import type { SetupState, SetupCommand } from '../../../../packages/shared/src/setup.ts'
export type User = { name: string, email: string, organizationId: string | null, setup: SetupState | null }

export async function currentUser(): Promise<User | null> {
  const response = await fetch('/api/me')
  if (response.status === 401) return null
  if (!response.ok) throw new Error('Session unavailable')
  return response.json()
}

export async function needsSetup(): Promise<boolean> {
  const response = await fetch('/api/setup')
  if (!response.ok) throw new Error('Setup unavailable')
  return (await response.json()).required
}

export function post(path: string, data: Record<string, string | boolean> | SetupCommand) {
  return fetch('/api/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
}
