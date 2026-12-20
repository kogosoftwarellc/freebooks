import type { Command, Result } from '../../../../packages/shared/src/bank-api.ts'
export async function bank(org: string, c: Command): Promise<Result> {
  const res = await fetch('/api/organizations/' + org + '/banking', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(c),
  })
  if (!res.ok)
    throw new Error(
      (await res.json().catch(() => null))?.message ??
        'Unable to complete request. Check the connection and retry.'
    )
  return res.json()
}
