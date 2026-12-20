---
id: FR-RPT-005
status: proposed
priority: must
module: rpt
---
# Reconciliation report

## Rules
Show the saved statement balances, cleared activity, outstanding items at reconciliation, difference, reviewer and completion time.

## Acceptance criteria
```gherkin
Scenario: Historical report
  Given a payment was outstanding at March reconciliation
  When it clears in April and March is reopened for viewing
  Then the March report still shows it outstanding
```
