---
id: FR-RPT-006
status: proposed
priority: must
module: rpt
---
# CSV reports

## Rules
Export the selected report with its filters, dates, currency and exact amounts. Quote fields correctly and prevent spreadsheet formulas in text cells.

## Acceptance criteria
```gherkin
Scenario: Filtered export
  Given a report is restricted to March
  When a user exports CSV
  Then rows and totals match the March view and formula-like customer names remain text
```
