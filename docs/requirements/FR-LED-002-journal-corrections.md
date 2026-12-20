---
id: FR-LED-002
status: proposed
priority: must
module: led
---
# Journal corrections

## Rules
Record the reason, actor and effective date. Reverse each original line with equal opposite amounts and link both entries. Post any replacement in the same transaction. Enforce locks and idempotency. Use the originating workflow for linked payments and invoices.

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
