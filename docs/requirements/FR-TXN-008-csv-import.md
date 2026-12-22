---
id: FR-TXN-008
status: verified
priority: should
module: txn
---
# CSV import

## Rules
Select a bank account and map date, description, signed amount and optional external ID. Preview parsed values and row errors before confirmation. Reject invalid dates, currency mismatches and unsupported precision. Preserve file and row provenance. Retry identical imports idempotently. Flag uncertain duplicates across files for review without collapsing legitimate identical rows. Use the shared review queue without posting.

## Acceptance criteria
```gherkin
Scenario: Retry file
  Given a file contains two identical rows without external IDs
  When the same confirmed file is imported twice for one account
  Then two distinct review items exist and neither is posted

Scenario: Invalid row
  Given a USD file has an amount with three decimal places
  When a user previews the file
  Then the row error is visible and no transaction has been saved
```
