import { minorUnits } from './journal.ts'
export const states = ['unreviewed', 'matched', 'posted', 'excluded', 'all', 'discrepancies'] as const
export type Filter = {
  account?: string
  status?: typeof states[number]
  text?: string
  from?: string
  to?: string
  min?: string
  max?: string
  page?: number
}
export type Mapping = {
  date: number
  description: number
  amount: number
  external?: number
  currency?: number
  payee?: number
}
export function signed(text: string, exponent: number) {
  if (!/^[+-]?\d+(\.\d+)?$/.test(text) || text.length > 32) return null
  const value = text.replace(/^[+-]/, '')
  if (/^0+(\.0+)?$/.test(value) && (value.split('.')[1]?.length ?? 0) <= exponent) return 0n
  const n = minorUnits(value, exponent)
  return n === null ? null : text.startsWith('-') ? -n : n
}
export function validDate(s: string) {
  return (
    /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s
  )
}
export type Evidence = { date: string; description: string; amount: string; payee: string | null; status: string }
export type Preview = { position: number; external: string | null; error: string | null } & Evidence
export type BankAccount = {
  id: string
  name: string
  currency: string
  mapping: string | null
  ledger: string | null
  connection: string | null
  status: string | null
  last: string | null
  failed: number
  count: number
}
export type Target = { id: string; revision: number; mapping: string | null; event: string | null }
export type Row = Evidence &
  Target & {
    account: string
    state: string
    source: string
    reason: string | null
    line: string | null
    entry: string | null
    linked: number | null
    priorPosting: number
    category: string | null
    duplicates: string[]
  }
export type Page = {
  pendingFeeds: { id: string; provider: string; failed: number }[]
  environment: string | null
  accounts: BankAccount[]
  items: Row[]
  total: number
  imports: number
  exponent: number
  configured: boolean
}
export type Details = {
  item: Row
  history: (Evidence & { revision: number })[]
  events: {
    line: string | null
    entry: string | null
    actor: string
    time: string
    action: string
    reason: string | null
  }[]
  matches: { id: string; date: string; description: string }[]
  transfers: Row[]
  duplicates: Row[]
}
export const target = ({ id, revision, mapping, event }: Target): Target => ({ id, revision, mapping, event })
export const changed = (r: Row) => r.linked !== null && r.linked !== r.revision
export const eligible = (r: Row) =>
  !!r.mapping && r.state === 'unreviewed' && ['confirmed', 'settled'].includes(r.status) && BigInt(r.amount) !== 0n
