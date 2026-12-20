---
id: FR-INV-006
status: proposed
priority: must
module: inv
---
# Payment terms

## Rules
Capture terms and an explicit due date on issue. Display overdue status for outstanding amounts after the due date in the organization timezone.

## Acceptance criteria
```gherkin
Scenario: Overdue invoice
  Given an unpaid invoice was due yesterday
  When the owner opens the invoice list
  Then the invoice appears overdue with its outstanding amount
```
