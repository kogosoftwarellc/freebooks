import { expect, it } from 'vitest'
import type { BankReader } from '../../packages/persistence/src/banking.ts'

// The adapter provides a fresh organization with an authenticated owner and no imports.
export function bankingContract(reader: () => BankReader) {
  it('FR-TXN-008 previews a signed amount beyond Number precision without persisting it', () => {
    const store = reader()
    const rows = store.inspect('date,label,sum\n2026-03-01,"Office, Inc",-90071992547409.93', {
      date: 0, description: 1, amount: 2,
    })
    expect(rows).toMatchObject([{ description: 'Office, Inc', amount: '-9007199254740993', error: null }])
    expect(store.list({ status: 'all' }).imports).toBe(0)
  })
  it('FR-TXN-009 rejects inverted date ranges and excess precision', () => {
    const store = reader()
    expect(() => store.list({ from: '2026-03-02', to: '2026-03-01' })).toThrow()
    expect(() => store.list({ max: '1.005' })).toThrow()
  })
  it('FR-TXN-011 denies unknown transaction details', () => {
    expect(() => reader().details(crypto.randomUUID())).toThrow()
  })
}
