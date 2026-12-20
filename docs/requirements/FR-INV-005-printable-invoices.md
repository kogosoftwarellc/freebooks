---
id: FR-INV-005
status: proposed
priority: must
module: inv
---
# Printable invoices

## Rules
Provide print view and PDF download from issued snapshots. Include business and customer details, invoice number, dates, currency, items with exact quantities, exact unit prices and rounded line amounts, totals and outstanding amount.

## Acceptance criteria
```gherkin
Scenario: Display a reproducible total
  Given three issued lines each for 0.5 units at 10.01 USD
  When a user views the print version and downloads the PDF
  Then both show three amounts of 5.01 USD and a total of 15.03 USD

Scenario: Historical invoice
  Given an issued invoice references a renamed service
  When a user downloads its PDF
  Then the original description and price match the print view
```
