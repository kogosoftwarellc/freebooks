---
id: FR-DATA-001
status: proposed
priority: must
module: data
---
# Backup and restore

## Rules
Create a consistent backup of the entire application database including identities, memberships, audit records and schema version. Restrict full backup and restore to an instance administrator verified independently of organization ownership. Validate compatibility and integrity before replacing data. Document required external keys.

## Acceptance criteria
```gherkin
Scenario: Round trip
  Given a backup contains two organizations and posted entries
  When an administrator restores it into an empty instance with the required keys
  Then users can sign in and both ledgers, permissions, histories and report totals match

Scenario: Invalid archive
  Given an instance contains live books
  When an administrator attempts a corrupt restore
  Then the operation fails and existing data is unchanged
```
