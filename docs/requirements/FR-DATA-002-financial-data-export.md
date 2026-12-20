---
id: FR-DATA-002
status: proposed
priority: must
module: data
---
# Financial data export

## Rules
Allow an owner to export all organization financial records and audit history in documented machine-readable tables with stable IDs, links, currencies and exact amounts. Exclude credentials and unrelated organizations.

## Acceptance criteria
```gherkin
Scenario: Portable records
  Given A and B contain invoices and payments
  When A’s owner exports A
  Then the export reconstructs A’s invoice-to-payment and posting links and contains no B records or secrets
```
