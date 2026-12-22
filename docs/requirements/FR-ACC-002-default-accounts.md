---
id: FR-ACC-002
status: verified
priority: must
module: acc
---
# Default accounts

## Rules
Offer a starter chart with Cash, Checking, Accounts Receivable, Accounts Payable, Owner Equity, Service Revenue and General Expense. Assign stable organization-specific account references for workflows.

## Acceptance criteria
```gherkin
Scenario: Retry initialization
  Given a starter chart exists
  When initialization runs again
  Then no accounts are duplicated and custom names are preserved
```
