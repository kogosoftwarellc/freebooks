export type Line = { accountId: string, side: 'debit' | 'credit', amountMinor: string }
export type Draft = { description: string, lines: Line[] }
export type JournalCommand = { key: string, date: string, currency: string } & (
  | { action: 'post', entry: Draft }
  | { action: 'correct', originalId: string, reason: string, replacement?: Draft }
)
export type Entry = Draft & {
  id: string, date: string, kind: string, actor: string, postedAt: string,
  originalId: string | null, reversalId: string | null, replacementId: string | null,
  reason: string | null, correctionReason: string | null,
}
export type Journal = { exponent: number, lockedThrough: string | null, entries: Entry[] }
export type Receipt = { entryId: string, replacementId: string | null }

export function minorUnits(text: string, exponent: number): bigint | null {
  if (!/^\d+(\.\d+)?$/.test(text)) return null
  const [whole, fraction = ''] = text.split('.')
  if (fraction.length > exponent) return null
  const value = BigInt(whole + fraction.padEnd(exponent, '0'))
  return value > 0n && value <= 9223372036854775807n ? value : null
}

export function decimal(value: bigint, exponent: number): string {
  if (value < 0n) return '-' + decimal(-value, exponent)
  const digits = value.toString().padStart(exponent + 1, '0')
  return exponent ? digits.slice(0, -exponent) + '.' + digits.slice(-exponent) : digits
}
