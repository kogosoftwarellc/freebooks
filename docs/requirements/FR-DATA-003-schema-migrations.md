---
id: FR-DATA-003
status: verified
priority: must
module: data
---
# Schema migrations

## Rules
Version migrations per database plugin. Include Better Auth tables. Prevent use of partially migrated or incompatible databases.

## Acceptance criteria
```gherkin
Scenario: Upgrade once
  Given a supported older SQLite database contains postings and users
  When the upgrade runs twice
  Then each migration is applied once and prior balances and identities are preserved

Scenario: Failed upgrade
  Given a migration fails midway
  When the application tries to write
  Then writes are blocked until a consistent schema is available
```
