---
id: FR-TXN-002
status: implementing
priority: must
module: txn
---
# Manual receipts and expenses

## Rules
Capture date, payee, positive amount, money account and category. For a simple paid expense debit expense and credit the money account. For a direct earned receipt debit the money account and credit income. Use matching for existing activity.

## Acceptance criteria
```gherkin
Scenario: Expense
  Given Checking is active
  When a user records 25.00 USD paid for software
  Then one entry debits Software Expense and credits Checking by 25.00 USD

Scenario: Direct receipt
  Given no invoice or existing entry covers a sale
  When a user records 40.00 USD received in Cash
  Then Cash is debited and Service Revenue credited 40.00 USD
```
