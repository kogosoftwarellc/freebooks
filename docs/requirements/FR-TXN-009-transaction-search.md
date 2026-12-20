---
id: FR-TXN-009
status: proposed
priority: must
module: txn
---
# Transaction search

## Rules
Filter by date range, account, payee, amount and review status. Apply filters together within one organization.

## Acceptance criteria
```gherkin
Scenario: Find unreviewed items
  Given two checking imports have different payees
  When a reviewer filters by checking, unreviewed status and one payee
  Then only the matching import appears
```
