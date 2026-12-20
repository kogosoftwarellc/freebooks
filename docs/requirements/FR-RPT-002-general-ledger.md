---
id: FR-RPT-002
status: proposed
priority: must
module: rpt
---
# General ledger

## Rules
Group FR-LED-003 registers by account for a selected range. Include opening and closing balances, totals and source links.

## Acceptance criteria
```gherkin
Scenario: Trace activity
  Given a journal touches two accounts
  When a user expands both accounts in the general ledger
  Then both lines link to the same journal entry
```
