---
id: FR-TXN-011
status: proposed
priority: must
module: txn
---
# Bank transaction details

## Rules
- Open a row from FR-TXN-010 to inspect the account, date, signed amount, currency, payee, original imported description, source, bank status and review status. Show normalized revision history and any discrepancy alongside the revision used for a ledger link.
- Show the recorded category, linked journal entry and line, exclusion reason and review history where applicable. Include actor and time for review actions. Never expose raw provider payloads or credentials.
- Apply FR-AUTH-002 to direct access and FR-TXN-012 to actions. Returning preserves list filters and page.

## Acceptance criteria
```gherkin
Scenario: Trace a changed import
  Given a matched import on page two has a newer amount revision
  When a viewer opens its details
  Then both amounts, the discrepancy and the original journal link are visible
  And returning restores page two with the same filters

Scenario: Inspect an exclusion
  Given a reviewer excluded an import as a duplicate
  When a viewer opens the import
  Then the original description, exclusion reason, reviewer and time are visible
  And no review action is available
```
