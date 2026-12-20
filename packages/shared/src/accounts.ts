import type { Business } from './setup.ts'
export type { Business } from './setup.ts'

export const types = ['asset', 'liability', 'equity', 'income', 'expense'] as const
export type Fields = {
  code: string
  name: string
  type: typeof types[number]
  parentId: string | null
}
export type LedgerAccount = Fields & {
  id: string
  active: boolean
  starter: boolean
  posted: boolean
}
export type AccountCommand =
  | { action: 'create', fields: Fields }
  | { action: 'edit', id: string, fields: Fields }
  | { action: 'activate' | 'deactivate' | 'delete', id: string }

export type Books = {
  id: string
  business: Business
  writable: boolean
  accounts: LedgerAccount[]
  activity: { action: string, label: string, date: string }[]
}
