---
id: FR-AUD-001
status: implementing
priority: must
module: aud
---
# Audit history

## Rules
Record organization, actor or system identity, timestamp, action, affected IDs and relevant changes for financial edits, approvals, posting, reversals and permission changes. Keep history append-only and omit secrets. Allow authorized users to trace linked records.

## Acceptance criteria
```gherkin
Scenario: Trace correction
  Given a bookkeeper corrected a posting
  When an owner opens its history
  Then the original, actor, reason, time and linked correction are visible

Scenario: Protect history
  Given a user can edit a customer
  When they attempt to delete its audit record
  Then the record remains unchanged
```
