import type { Evidence, Filter, Page, Details, Mapping, Preview } from '../../shared/src/banking.ts'
export type FeedAccount = { id: string; name: string; currency: string }
export type Change = Evidence & { id: string; account: string; pending: string | null; currency: string }
export type Sync = { accounts: FeedAccount[]; changes: Change[]; removed: string[]; cursor: string }
export type Connection = { id: string; credential: string; cursor: string | null }
export interface BankReader {
  list(filter: Filter): Page
  details(id: string): Details
  inspect(file: string, mapping: Mapping): Preview[]
}
