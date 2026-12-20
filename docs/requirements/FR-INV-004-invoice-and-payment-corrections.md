---
id: FR-INV-004
status: proposed
priority: must
module: inv
---
# Invoice and payment corrections

## Rules
Preserve invoice numbers, snapshots and history. Void an unpaid cash invoice without posting. For accrual reverse the issue entry on void. Correct payments with linked reversals of the actual allocation and update outstanding amounts atomically. Reject direct void while payments remain applied.

## Acceptance criteria
```gherkin
Scenario: Void unpaid accrual invoice
  Given a 50.00 USD issue created a receivable
  When an authorized user voids it in an open period
  Then a linked reversal clears the receivable and revenue and preserves the invoice

Scenario: Reverse receipt
  Given a cash invoice for 50.00 USD was paid in full by mistake
  When the user reverses that payment
  Then 50.00 is outstanding again and the original receipt and reversal remain visible
```
