---
id: FR-TXN-009
status: verified
priority: must
module: txn
---
# Transaction search

## Rules
Filter by date range, account, payee, amount and review status. Apply filters together within one organization.

Match case-insensitive substrings in payee or description. Include both endpoints for transaction dates and signed amount ranges in the organization currency. Allow either bound alone and reject inverted ranges.

## Acceptance criteria
```gherkin
Scenario: Find unreviewed items
  Given two checking imports have different payees
  When a reviewer filters by checking, unreviewed status and one payee
  Then only the matching import appears

Scenario: Combine text and inclusive ranges
  Given a March 1 withdrawal of -25.00 USD has description OFFICE SUPPLY
  When the reviewer searches for supply from March 1 through March 5 with amounts from -30.00 to -25.00 USD
  Then the withdrawal appears
```
