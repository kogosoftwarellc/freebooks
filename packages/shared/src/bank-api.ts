import { z } from 'zod'
import { validDate, states } from './banking.ts'
const id = z.uuid(),
  s = z.string(),
  opt = s.nullable(),
  n = z.number().int(),
  col = n.nonnegative()
const target = z.strictObject({ id, revision: n, mapping: opt, event: opt })
const mapping = z.strictObject({
  date: col,
  description: col,
  amount: col,
  currency: col.optional(),
  external: col.optional(),
  payee: col.optional(),
})
const file = s.min(1).max(2000000)
const reason = s.trim().min(1).max(500)
const review = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('exclude'), reason }),
  z.strictObject({ kind: z.literal('restore') }),
  z.strictObject({ kind: z.literal('retire'), reason }),
  z.strictObject({ kind: z.literal('distinct'), other: target }),
  z.strictObject({ kind: z.literal('match'), line: id }),
  z.strictObject({ kind: z.literal('transfer'), other: target }),
  z.strictObject({ kind: z.literal('categorize'), category: id }),
])
const date = s.refine(validDate).optional()
export const request = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('list'),
    filter: z.strictObject({
      account: id.optional(),
      status: z.enum(states).optional(),
      text: s.optional(),
      from: date,
      to: date,
      min: s.optional(),
      max: s.optional(),
      page: n.min(1).max(10000000).optional(),
    }),
  }),
  z.strictObject({ action: z.literal('details'), id }),
  z.strictObject({ action: z.literal('headers'), file }),
  z.strictObject({ action: z.literal('preview'), file, mapping }),
  z.strictObject({ action: z.literal('import'), file, mapping, account: id }),
  z.strictObject({ action: z.literal('create'), name: s.trim().min(1).max(120), key: id }),
  z.strictObject({ action: z.literal('map'), account: id, ledger: id, previous: opt, key: id }),
  z.strictObject({
    action: z.literal('review'),
    items: z.array(target).min(1).max(50),
    decision: review,
    key: id,
  }),
  z.strictObject({ action: z.literal('link') }),
  z.strictObject({ action: z.literal('connect'), token: s.min(1) }),
  z.strictObject({ action: z.literal('sync'), id }),
  z.strictObject({ action: z.literal('disconnect'), id }),
])
export type Command = z.infer<typeof request>
export type Review = Extract<Command, { action: 'review' }>
const evidence = z.object({ date: s, description: s, amount: s, payee: opt, status: s })
const row = evidence.extend({
  ...target.shape,
  account: s,
  state: s,
  source: s,
  reason: opt,
  line: opt,
  entry: opt,
  linked: n.nullable(),
  priorPosting: n,
  category: opt,
  duplicates: z.array(s),
})
const account = z.object({
  id: s,
  name: s,
  currency: s,
  mapping: opt,
  ledger: opt,
  connection: opt,
  status: opt,
  last: opt,
  failed: n,
  count: n,
})
export const response = z.object({
  page: z
    .object({
      pendingFeeds: z.array(z.object({ id: s, provider: s, failed: n })),
      environment: opt,
      accounts: z.array(account),
      items: z.array(row),
      total: n,
      imports: n,
      exponent: n,
      configured: z.boolean(),
    })
    .optional(),
  details: z
    .object({
      item: row,
      history: z.array(evidence.extend({ revision: n })),
      events: z.array(z.object({ line: opt, entry: opt, actor: s, time: s, action: s, reason: opt })),
      matches: z.array(z.object({ id: s, date: s, description: s })),
      transfers: z.array(row),
      duplicates: z.array(row),
    })
    .optional(),
  preview: z.array(evidence.extend({ position: n, external: opt, error: opt })).optional(),
  headers: z.array(s).optional(),
  token: s.optional(),
  id: s.optional(),
  results: z.array(z.object({ id: s, error: opt })).optional(),
})
export type Result = z.infer<typeof response>
