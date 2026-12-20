---
id: FR-RPT-004
status: proposed
priority: must
module: rpt
---
# Transaction detail

## Rules
List dated posted transactions with accounts, amounts, descriptions and source links. Support drill-down from financial statement totals with the same scope and dates.

## Acceptance criteria
```gherkin
Scenario: Trace income
  Given two receipts contribute 30.00 and 70.00 USD to income
  When a user opens the 100.00 USD income total
  Then both contributing receipts appear and sum to the total
```
