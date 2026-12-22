---
id: FR-SYS-003
status: verified
priority: must
module: sys
---
# Optional integrations

## Rules
Allow setup without provider credentials. Isolate integration failures from manual workflows.

## Acceptance criteria
```gherkin
Scenario: Provider outage
  Given bank sync is unavailable
  When a user saves a manual transaction
  Then the save succeeds and the sync failure remains visible separately
```
