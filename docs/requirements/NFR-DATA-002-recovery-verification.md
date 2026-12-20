---
id: NFR-DATA-002
status: proposed
priority: must
module: data
---
# Recovery verification

## Rules
Exercise FR-DATA-001 against a clean database using representative data before releasing migration changes.

## Acceptance criteria
```gherkin
Scenario: Verify restore
  Given a fixture includes posted and reversed entries
  When a backup is restored and checked
  Then entry IDs, links, audit records and exact report totals match the fixture
```
