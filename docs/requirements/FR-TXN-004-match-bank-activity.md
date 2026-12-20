---
id: FR-TXN-004
status: proposed
priority: must
module: txn
---
# Match bank activity

## Rules
Offer candidate posted lines by organization, mapped account, direction, currency and exact amount. Require explicit confirmation. Enforce one match per import and bank line. Keep unmatched items in review. For an unpaid invoice use the payment workflow and link the resulting line atomically.

## Acceptance criteria
```gherkin
Scenario: Already paid
  Given a 500.00 USD invoice payment is recorded to Checking
  When the reviewer confirms a matching Checking deposit
  Then the deposit links to the payment with no new entry or income

Scenario: Wrong amount
  Given a deposit differs from the recorded amount
  When a user attempts an exact match
  Then the match fails and the deposit remains in review
```
