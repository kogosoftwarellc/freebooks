---
id: FR-RPT-001
status: proposed
priority: must
module: reporting
---
# Basic financial reports

## Goal
Generate Trial Balance, Profit and Loss, and Balance Sheet from posted journal entries.

## Rules
- Only posted ledger entries contribute to balances.
- Reports are scoped by organization and appropriate effective dates.
- Trial Balance debit and credit totals must match.
- Profit and Loss reports income and expense activity for a date range.
- Balance Sheet reports assets, liabilities, and equity as of a date, including current-period earnings appropriately.

## Acceptance criteria
```gherkin
Scenario: Trial balance
  Given posted balanced entries exist
  When the user generates a trial balance
  Then total debits equal total credits

Scenario: Exclude imported-only bank data
  Given an imported bank transaction has not been posted
  When a report is generated
  Then the imported-only transaction does not affect the report
```
