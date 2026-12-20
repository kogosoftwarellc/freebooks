---
id: NFR-SEC-002
status: proposed
priority: must
module: sec
---
# Organization isolation

## Rules
Apply organization scope to reads, writes, joins, exports and background work.

## Acceptance criteria
```gherkin
Scenario: Indirect access
  Given a user belongs only to A
  When they supply B’s invoice ID on an A payment request
  Then no B data is disclosed and neither ledger changes
```
