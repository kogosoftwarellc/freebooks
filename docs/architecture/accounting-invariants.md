# Accounting invariants

- Every posted journal entry has at least two lines and balances: sum(debits) = sum(credits) within the same currency.
- Each line references an existing active ledger account; account types are Asset, Liability, Equity, Income, Expense.
- Posted entries are immutable. Corrections use reversing or adjusting entries linked to the original.
- A bank transaction is external evidence, not itself a journal entry.
- The accounting ledger is the source of truth for balances and financial statements.
- Store amounts in integer minor units (with explicit currency and currency precision) or a suitable exact decimal type.
- Posting must be atomic and idempotent; failures must not create partial entries.
- Imported bank transactions may remain unposted until classified and approved.
- All records are scoped to an organization; access controls must enforce that scope.
- Reconciliation must preserve a record of what cleared and when.

## Open decisions
Cash vs accrual defaults; handling transfers, opening balances, refunds, multicurrency, tax, and bank-feed corrections. Decide explicitly before production use.
