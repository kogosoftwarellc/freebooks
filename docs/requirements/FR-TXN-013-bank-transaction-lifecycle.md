---
id: FR-TXN-013
status: verified
priority: must
module: txn
---
# Bank transaction lifecycle

## Rules
- Track bank status separately from review status. Show pending imports in review. Block posting and matching until settlement. Confirmed CSV rows are eligible for review without a provider status. Removed evidence cannot be posted or matched.
- When a provider explicitly links a settlement to a pending item on the same account, preserve both source identities and show only the settlement as current activity. Keep the pending history accessible. Without an explicit link, retain distinct identities.
- Preserve earlier revisions on modification or removal. Flag changed or removed linked items in the queue and details even when their review status remains Posted or Matched. Keep original matches, mappings and ledger entries intact. Require manual review and block repeat posting. Never automatically reverse, rematch or rewrite an entry.

## Acceptance criteria
```gherkin
Scenario: Pending withdrawal settles
  Given a pending withdrawal is visible but cannot be posted or matched
  When a settlement explicitly references it on the same account
  Then one current withdrawal appears with the settled amount and pending history
  And replaying the sync creates no additional item or journal entry

Scenario Outline: Protect linked evidence
  Given an import with status <review> is linked to a posted line
  When the provider reports the import as <change>
  Then a discrepancy appears with the original link and <review> status intact
  And the ledger is unchanged and repeat posting is blocked

  Examples:
    | review  | change   |
    | Posted  | modified |
    | Posted  | removed  |
    | Matched | modified |
    | Matched | removed  |
```
