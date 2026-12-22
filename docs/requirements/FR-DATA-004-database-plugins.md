---
id: FR-DATA-004
status: implementing
priority: must
module: data
---
# Database plugins

## Rules
Select a registered adapter implementing the shared repository, transaction, migration and auth interfaces described in ADR-002. Provide SQLite first. Fail explicitly for unknown adapters.

## Acceptance criteria
```gherkin
Scenario: SQLite initialization
  Given an empty SQLite database is selected
  When initialization finishes
  Then auth and accounting repositories operate on the migrated database

Scenario: Invalid selection
  Given an unknown adapter is configured
  When initialization starts
  Then it fails without creating a fallback database
```
