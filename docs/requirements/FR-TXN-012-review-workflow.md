---
id: FR-TXN-012
status: verified
priority: must
module: txn
---
# Transaction review workflow

## Rules
- Owners and bookkeepers review imports. Viewers can inspect them. Enforce permissions, current revision, state and eligibility on the server at confirmation. Reject stale decisions and prompt a refresh. Retrying an already successful request returns its original result.
- Start in Unreviewed. Offer matching and transfer checks before categorization. On confirmation, matching an existing line (FR-TXN-004) yields Matched and categorizing with a new posting (FR-TXN-001) yields Posted. Follow FR-BANK-002 and FR-TXN-013. Leave ambiguous items in review.
- Exclusion moves eligible Unreviewed items to Excluded. Restore returns them to Unreviewed (FR-TXN-007). Never directly reset Posted or Matched items. Preserve linked evidence and use the applicable correction workflow.
- Record actor, time, prior and resulting state and relevant links atomically with each successful action.

## Acceptance criteria
```gherkin
Scenario: Confirm an existing match
  Given an eligible unreviewed import and a matching posted line
  When a bookkeeper confirms the match twice with the same request key
  Then the item is Matched with one active link and one review event
  And no new entry exists

Scenario: Prevent a stale posting
  Given an owner opened an unreviewed item that a bookkeeper subsequently excluded
  When the owner confirms categorization from the old view
  Then the API rejects the action and requests a refresh
  And the item remains Excluded without a posting
```
