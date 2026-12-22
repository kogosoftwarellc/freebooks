---
id: NFR-DATA-001
status: verified
priority: must
module: data
---
# Transaction durability

## Rules
Commit related writes atomically. Enforce uniqueness under concurrent requests and retain committed data across restart.

## Acceptance criteria
```gherkin
Scenario: Concurrent retry
  Given two identical posting requests share a key
  When they run concurrently and the database reopens
  Then one entry exists and both requests resolve to its ID

Scenario: Interrupted write
  Given an error occurs after the first line is written
  When the transaction rolls back
  Then no entry, line or consumed key remains
```
