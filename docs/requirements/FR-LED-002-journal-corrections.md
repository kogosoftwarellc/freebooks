---
id: FR-LED-002
status: implemented
priority: must
module: led
---
# Journal corrections

## Rules
Record the reason, actor and effective date. Reverse each original line with equal opposite amounts and link both entries. Post any replacement in the same transaction. Enforce locks and idempotency. Use the originating workflow for linked payments and invoices.

For manual corrections, default to the original effective date. The reversal and optional replacement must share an open date on or after the original. If the default date is locked, ask the user to select a later date. Reject a second reversal of the same entry. A replacement may itself be corrected.

Leave corrections that involve inactive accounts, active bank matches or reconciled lines unavailable pending a policy decision.

## Acceptance criteria
```gherkin
Scenario: Correct amount
  Given a 30.00 USD expense was posted in error
  When a bookkeeper corrects it to 20.00 USD
  Then the original remains and a linked reversal and replacement leave 20.00 USD of expense

Scenario: Retry correction
  Given a correction succeeded
  When the same correction is retried
  Then the original result returns without another reversal
```
