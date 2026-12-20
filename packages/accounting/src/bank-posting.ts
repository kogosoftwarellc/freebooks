import type { LedgerAccount } from '../../shared/src/accounts.ts'
import type { Line } from '../../shared/src/journal.ts'
import { JournalError, validatePosting } from './journal.ts'

type Activity = { amount: string, date: string, description: string }

// Both bases use this path only for earned income, ordinary expenses and transfers.
export function bankPosting(
  activity: Activity,
  counterpart: Activity | null,
  bank: string,
  offset: string,
  accounts: LedgerAccount[],
  lockedThrough: string | null,
) {
  const active = new Map(accounts.filter(a => a.active).map(a => [a.id, a.type]))
  const amount = BigInt(activity.amount)
  const deposit = amount > 0n
  const required = counterpart ? 'asset' : deposit ? 'income' : 'expense'
  if (bank === offset || active.get(bank) !== 'asset' || active.get(offset) !== required) {
    throw new JournalError('Choose distinct active accounts with the correct type.')
  }
  if (counterpart && BigInt(counterpart.amount) !== -amount) {
    throw new JournalError('Transfer amounts must offset exactly.')
  }
  if (lockedThrough && (activity.date <= lockedThrough || (counterpart && counterpart.date <= lockedThrough))) {
    throw new JournalError('Posting period is locked.')
  }
  const amountMinor = String(deposit ? amount : -amount)
  const lines: Line[] = [
    { accountId: bank, side: deposit ? 'debit' : 'credit', amountMinor },
    { accountId: offset, side: deposit ? 'credit' : 'debit', amountMinor },
  ]
  validatePosting({ description: activity.description, lines }, new Set(active.keys()))
  return { date: counterpart && deposit ? counterpart.date : activity.date, lines }
}
