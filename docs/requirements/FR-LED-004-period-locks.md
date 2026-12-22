---
id: FR-LED-004
status: implementing
priority: must
module: led
---
# Period locks

## Rules
An owner can lock through an inclusive effective date. Enforce locks across manual, import, invoice and correction workflows. Record lock changes in audit history. A correction of an older entry uses an open date.

## Acceptance criteria
```gherkin
Scenario: Boundary
  Given books are locked through March 31
  When a user attempts a March 31 posting
  Then the operation fails without partial writes

Scenario: Later correction
  Given a March entry is locked and April is open
  When a reversal is posted on April 1
  Then March reports remain unchanged and April includes the reversal
```
