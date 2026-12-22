---
id: FR-ACC-001
status: verified
priority: must
module: accounting
---
# Chart of accounts

## Goal
An authorized user can create and manage ledger accounts for their organization.

## Preconditions
The user is authenticated and belongs to an organization.

## Inputs
Account name, unique account code, type (Asset/Liability/Equity/Income/Expense), optional parent account.

## Rules
- Account codes must be unique within an organization.
- An account with posted journal lines cannot be deleted; it may be deactivated.
- Starter accounts and accounts with posted lines retain their original type. Allow renaming, recoding, deactivation and reactivation. Preserve stable IDs and workflow references.
- Inactive accounts cannot be selected for new postings.
- A parent-child hierarchy must not contain cycles.

## Acceptance criteria
```gherkin
Scenario: Create an expense account
  Given an authorized user in organization A
  When they create account 6100 named "Software Subscriptions" of type Expense
  Then the account is available for journal posting in organization A

Scenario: Reject duplicate account code
  Given account 6100 already exists in organization A
  When the user creates another account with code 6100
  Then the operation is rejected without changing existing accounts

Scenario: Preserve the type of a starter account
  Given an active starter asset account
  When an owner attempts to change it to an expense
  Then the change is rejected and renaming, recoding and deactivation remain available

Scenario: Protect historical postings
  Given an account has posted journal lines
  When the user attempts to delete it
  Then deletion is rejected and deactivation remains available
```

## Out of scope
Tax mappings, budgets, multi-currency account balances.
