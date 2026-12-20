import type { Draft, Line } from '../../shared/src/journal.ts'

export class JournalError extends Error {}

export function validatePosting(entry: Draft, active: ReadonlySet<string>) {
  if (!entry.description.trim()) throw new JournalError('Enter a description.')
  if (entry.lines.length < 2) throw new JournalError('Provide at least two lines.')
  let net = 0n
  for (const { accountId, side, amountMinor } of entry.lines) {
    if (!active.has(accountId)) throw new JournalError('Every line must use an active account in these books.')
    if (side !== 'debit' && side !== 'credit') throw new JournalError('Choose debit or credit.')
    if (!/^[1-9]\d{0,18}$/.test(amountMinor) || BigInt(amountMinor) > 9223372036854775807n) {
      throw new JournalError('Amounts must be positive whole minor units within range.')
    }
    net += (side === 'debit' ? 1n : -1n) * BigInt(amountMinor)
  }
  if (net !== 0n) throw new JournalError('Debits and credits must balance exactly.')
}

export function reverse(lines: Line[], reason: string): Draft {
  if (!reason.trim()) throw new JournalError('Enter a correction reason.')
  return {
    description: 'Reversal of entry · ' + reason,
    lines: lines.map(line => ({ ...line, side: line.side === 'debit' ? 'credit' : 'debit' })),
  }
}
