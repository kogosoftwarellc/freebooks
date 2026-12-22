---
id: FR-SET-001
status: verified
priority: must
module: set
---
# Business settings

## Rules
Owners set business name, timezone, fiscal start month, one currency and accounting basis per organization. Default to cash with accrual selectable at setup. Use the organization timezone for date boundaries. See the accounting invariants for changes after activity.

## Acceptance criteria
```gherkin
Scenario: Default basis
  Given a new owner has not chosen a basis
  When they complete setup with USD and a January year start
  Then the organization uses cash and USD

Scenario: Select accrual
  Given an owner selects accrual during setup
  When they issue a service invoice
  Then the accrual rule in FR-INV-001 applies
```
