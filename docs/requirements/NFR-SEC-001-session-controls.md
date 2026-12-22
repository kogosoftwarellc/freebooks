---
id: NFR-SEC-001
status: implemented
priority: must
module: sec
---
# Session controls

## Rules
Validate sessions server-side. Reject expired or revoked sessions and recheck permissions on protected requests.

## Acceptance criteria
```gherkin
Scenario: Revoke access
  Given a member has an active session
  When an owner removes them and they request the journal
  Then the API denies access
```
