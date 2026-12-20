---
id: FR-INV-002
status: proposed
priority: must
module: inv
---
# Invoice numbering

## Rules
Owners configure a number prefix and next sequence. Allocate a unique organization-scoped number atomically on issue. Preserve issued and void numbers. Retries return the original invoice.

## Acceptance criteria
```gherkin
Scenario: Concurrent issue
  Given two drafts in A share a prefix
  When both are issued concurrently
  Then they receive distinct numbers and neither number changes on retry
```
