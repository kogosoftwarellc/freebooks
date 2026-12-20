import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { z } from 'zod'
import type { Sync, Connection } from '../../persistence/src/banking.ts'
import { signed, validDate } from '../../shared/src/banking.ts'
import { BankError } from './csv.ts'
const s = z.string().min(1)
const account = z.object({ account_id: s, name: s, balances: z.object({ iso_currency_code: s }) })
const txn = z.object({
  transaction_id: s,
  account_id: s,
  pending: z.boolean(),
  pending_transaction_id: s.nullish(),
  date: s.refine(validDate),
  name: s,
  merchant_name: s.nullish(),
  iso_currency_code: s,
  amount: s,
})
const page = z.object({
  accounts: z.array(account),
  added: z.array(txn),
  modified: z.array(txn),
  removed: z.array(z.object({ transaction_id: s })),
  next_cursor: z.string(),
  has_more: z.boolean(),
})
export function plaid(env: NodeJS.ProcessEnv = process.env, send = fetch) {
  const { PLAID_ENV: mode, PLAID_CLIENT_ID: client_id, PLAID_SECRET: secret, PLAID_TOKEN_KEY: key } = env
  if (
    !client_id ||
    !secret ||
    !key ||
    !/^[a-f0-9]{64}$/i.test(key) ||
    !['sandbox', 'production'].includes(mode ?? '')
  )
    return null
  const provider = 'Plaid ' + mode
  async function call<T>(path: string, data: object, schema: z.ZodType<T>): Promise<T> {
    try {
      const res = await send('https://' + mode + '.plaid.com/' + path, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(30000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_id, secret, ...data }),
      })
      if (!res.ok) throw new Error()
      // Preserve the JSON number's decimal representation before conversion to minor units.
      const json = JSON.parse(await res.text(), (name, value, ctx?: { source?: string }) =>
        name === 'amount' && typeof value === 'number' ? ctx?.source : value
      )
      return schema.parse(json)
    } catch {
      throw new BankError('Bank service unavailable. Retry the request.')
    }
  }
  function token(c: Connection) {
    try {
      const [iv, tag, data] = c.credential.split('.').map((v) => Buffer.from(v, 'base64'))
      const decipher = createDecipheriv('aes-256-gcm', Buffer.from(key!, 'hex'), iv)
      decipher.setAAD(Buffer.from(provider + c.id))
      decipher.setAuthTag(tag)
      return Buffer.concat([decipher.update(data), decipher.final()]).toString()
    } catch {
      throw new BankError('Check the bank credential configuration.')
    }
  }
  return {
    provider,
    async link(user: string) {
      return (
        await call(
          'link/token/create',
          {
            client_name: 'FreeBooks',
            user: { client_user_id: user },
            products: ['transactions'],
            transactions: { days_requested: 90 },
            country_codes: ['US'],
            language: 'en',
            account_filters: { depository: { account_subtypes: ['checking', 'savings'] } },
          },
          z.object({ link_token: s })
        )
      ).link_token
    },
    async exchange(public_token: string, id: string) {
      const result = await call(
        'item/public_token/exchange',
        { public_token },
        z.object({ item_id: s, access_token: s })
      )
      const iv = randomBytes(12),
        cipher = createCipheriv('aes-256-gcm', Buffer.from(key, 'hex'), iv)
      cipher.setAAD(Buffer.from(provider + id))
      const data = Buffer.concat([cipher.update(result.access_token), cipher.final()])
      return {
        external: result.item_id,
        credential: [iv, cipher.getAuthTag(), data].map((b) => b.toString('base64')).join('.'),
      }
    },
    async disconnect(c: Connection) {
      await call('item/remove', { access_token: token(c) }, z.object({ request_id: s }))
    },
    async sync(c: Connection, exponent: number) {
      const out: Sync = { changes: [], removed: [], accounts: [], cursor: c.cursor ?? '' }
      const access_token = token(c)
      do {
        const p = await call(
          'transactions/sync',
          { access_token, cursor: out.cursor || undefined, count: 500 },
          page
        )
        if (p.has_more && out.cursor === p.next_cursor) throw new BankError('Sync did not advance. Retry.')
        out.cursor = p.next_cursor
        for (const a of p.accounts)
          out.accounts.push({ id: a.account_id, name: a.name, currency: a.balances.iso_currency_code })
        for (const t of [...p.added, ...p.modified]) {
          const amount = signed(t.amount, exponent)
          if (amount === null) throw new BankError('Invalid bank amount precision.')
          out.changes.push({
            account: t.account_id,
            id: t.transaction_id,
            pending: t.pending_transaction_id ?? null,
            currency: t.iso_currency_code,
            date: t.date,
            payee: t.merchant_name ?? null,
            description: t.name,
            amount: String(-amount),
            status: t.pending ? 'pending' : 'settled',
          })
        }
        out.removed.push(...p.removed.map((r) => r.transaction_id))
        if (!p.has_more) return out
      } while (true)
    },
  }
}
