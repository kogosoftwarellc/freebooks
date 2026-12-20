---
id: FR-ORG-001
status: proposed
priority: must
module: org
---
# Organizations

## Rules
An authenticated user can create an organization, become its owner and switch between organizations they belong to. Scope settings, records and permissions to the selected organization.

## Acceptance criteria
```gherkin
Scenario: Switch books
  Given a user owns A and B with different accounts
  When they switch from A to B
  Then only B accounts and settings appear

Scenario: Reject unauthorized selection
  Given a user belongs only to A
  When they request B by ID
  Then access is denied without returning B data
```
