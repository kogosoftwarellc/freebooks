---
id: FR-SYS-002
status: implemented
priority: must
module: sys
---
# Offline operation

## Rules
Support local sign-in, bookkeeping, invoicing, reconciliation, reporting and backups without internet access. Load required assets locally.

## Acceptance criteria
```gherkin
Scenario: Work offline
  Given external network access is unavailable
  When an owner signs in, records a manual expense and opens the ledger
  Then the saved expense appears without external requests
```
