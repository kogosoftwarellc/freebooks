---
id: NFR-UX-001
status: implementing
priority: must
module: ux
---
# Keyboard access

## Rules
Provide labeled controls, visible focus and keyboard access throughout the MVP workflows.

## Acceptance criteria
```gherkin
Scenario: Keyboard entry
  Given a user navigates without a pointer
  When they enter and submit a balanced journal entry
  Then all fields and actions are reachable and confirmation is announced
```
