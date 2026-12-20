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
- Only posted ledger entries contribute to these financial statements. Use the organization’s posting basis without recognizing unpaid cash invoices. Show the basis, currency and date range. FR-RPT-003 separately tracks unpaid invoices.
- Reports are scoped by organization and appropriate effective dates.
- Trial Balance debit and credit totals must match.
- Profit and Loss reports income and expense activity for a date range.
- Balance Sheet reports assets, liabilities, and equity as of a date, including prior fiscal earnings in equity and current fiscal earnings exactly once. Derive earnings from posted activity without requiring closing entries.

## Acceptance criteria
```gherkin
Scenario: Trial balance
  Given posted balanced entries exist
  When the user generates a trial balance
  Then total debits equal total credits

Scenario: Fiscal boundary
  Given a January fiscal start and only two cash sales of 70.00 USD in December and 30.00 USD in January
  When January profit and the January 31 balance sheet are requested
  Then January profit is 30.00 USD and assets and equity each total 100.00 USD

Scenario: Exclude imported-only bank data
  Given an imported bank transaction has not been posted
  When a report is generated
  Then the imported-only transaction does not affect the report
```
