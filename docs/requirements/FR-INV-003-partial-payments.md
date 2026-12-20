---
id: FR-INV-003
status: proposed
priority: must
module: inv
---
# Partial payments

## Rules
Apply a positive payment up to the outstanding amount. Use FR-INV-001 and the accounting invariants. Commit payment, posting, allocation and invoice balance together. Recheck outstanding balance under concurrent writes.

## Acceptance criteria
```gherkin
Scenario: Cash across months
  Given a January cash-basis invoice is 200.00 USD
  When 80.00 is received in February and 120.00 in March
  Then revenue is zero in January, 80.00 in February and 120.00 in March with nothing outstanding

Scenario: Allocate across income accounts
  Given cash invoice lines of 2.00 and 1.00 USD with separate income accounts
  When 1.00 USD is received followed by 2.00 USD
  Then the credits are 0.67 and 0.33 followed by 1.33 and 0.67 respectively

Scenario: Remainder tie
  Given two cash-basis lines for different income accounts are each 0.01 USD
  When the customer pays 0.01 USD twice
  Then the first cent credits the first line and the second credits the second line

Scenario: Overpayment
  Given an invoice has 20.00 USD remaining
  When a 25.00 USD payment is submitted
  Then no payment or posting is saved and 20.00 remains due
```
