---
id: NFR-OBS-001
status: implementing
priority: must
module: obs
---
# Diagnostics

## Rules
Include operation, outcome and correlation ID in diagnostic events. Keep diagnostics separate from audit history and apply NFR-SEC-003.

## Acceptance criteria
```gherkin
Scenario: Trace failure
  Given a bank import fails
  When a user reports the displayed reference
  Then the corresponding sanitized error can be found by that reference
```
