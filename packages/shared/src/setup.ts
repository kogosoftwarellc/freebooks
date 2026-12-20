export const starterAccounts = [
  { code: '1000', name: 'Cash', type: 'asset', role: 'cash' },
  { code: '1010', name: 'Checking', type: 'asset', role: 'checking' },
  { code: '1100', name: 'Accounts Receivable', type: 'asset', role: 'accounts_receivable' },
  { code: '2000', name: 'Accounts Payable', type: 'liability', role: 'accounts_payable' },
  { code: '3000', name: 'Owner Equity', type: 'equity', role: 'owner_equity' },
  { code: '4000', name: 'Service Revenue', type: 'income', role: 'service_revenue' },
  { code: '6000', name: 'General Expense', type: 'expense', role: 'general_expense' },
] as const

export type Business = {
  name: string
  currency: string
  basis: 'cash' | 'accrual'
  timezone: string
  month: number
}

export type SetupState =
  | { stage: 'organization' }
  | { stage: 'chart' | 'ready', id: string, business: Business,
      accounts: { code: string, name: string, type: string }[] }

export type SetupCommand =
  | { step: 'organization', business: Business }
  | { step: 'chart', id: string }
