---
id: FR-TXN-004
status: verified
priority: must
module: txn
---
# Match bank activity

## Rules
Offer candidate posted lines by organization, mapped account, direction, currency and exact amount. Require explicit confirmation. Enforce one match per import and bank line. Keep unmatched items in review. For an unpaid invoice use the payment workflow and link the resulting line atomically.

An owner or bookkeeper may retire an unreconciled link with a reason. Preserve the journal entry, original match, actor, time and reason. Return the import to review. An import that created a posting can be matched again but cannot create another posting. Block retirement of cleared lines and reconciliation openings.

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

Scenario: Retire an incorrect link
  Given an unreconciled match to a posted line
  When a reviewer retires the match with a reason
  Then the transaction returns to review with the original entry intact
  And the prior link and reason remain in history

Scenario: Protect cleared lines
  Given the linked line has cleared in a finalized reconciliation
  When a reviewer attempts to retire the match
  Then retirement is rejected and the link remains active
```
