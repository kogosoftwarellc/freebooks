---
id: FR-TXN-001
status: proposed
priority: must
module: transactions
---
# Categorize imported bank transaction

## Goal
Review a CSV or provider bank transaction and assign it to an appropriate ledger account.

## Preconditions
Transaction imported but not yet posted; chart of accounts exists.

## Rules
- First check for existing entries (FR-TXN-004) and transfers (FR-TXN-003). Require the bank mapping in FR-BANK-002.
- User selects a valid active category account, reviews amount/date/payee, and confirms posting.
- For an expense paid from a linked checking account, debit the expense account and credit checking ledger account.
- For a deposit, determine its economic nature; do not assume all deposits are income.
- Categorization and posting must be atomic and idempotent.
- Transfers, loan principal, refunds, split transactions, and ambiguous deposits require distinct workflows; do not force them into expense/income categories.
- Editing a posted categorization requires an auditable reversal/repost, not mutation.

## Acceptance criteria
```gherkin
Scenario: Categorize software expense
  Given a settled bank debit of 25.00 USD is imported but unposted in FreeBooks
  And Checking and Software Expense ledger accounts exist
  When the user confirms Software Expense as the category
  Then a journal entry debits Software Expense 25.00 USD
  And credits Checking 25.00 USD
  And the imported transaction is linked to that entry

Scenario: Retry save
  Given a transaction has already been categorized and posted
  When the same confirmation is retried
  Then no additional journal entry is created

Scenario: Ambiguous deposit
  Given a 500.00 USD bank deposit
  When its source is not known
  Then the application does not automatically classify it as revenue
```

## Out of scope
Automatic AI categorization and split transactions (separate future requirements).
