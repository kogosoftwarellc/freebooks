---
id: FR-TXN-007
status: verified
priority: must
module: txn
---
# Exclude imports

## Rules
Allow a reviewer to exclude an unposted, unmatched import with a reason and restore it to review. Preserve source identity and audit history across syncs.

Show the recorded reason in Excluded transaction details. An owner or bookkeeper can confirm Restore there. Return the item to Unreviewed, retain the original reason in history and record who restored it and when. Restoration never creates a posting or match.

## Acceptance criteria
```gherkin
Scenario: Repeated feed
  Given a duplicate import was excluded with a reason
  When the same provider ID returns
  Then it remains excluded without a ledger entry

Scenario: Linked item
  Given an import has a posted link
  When a user attempts exclusion
  Then the link remains and exclusion is refused

Scenario: Restore a mistaken exclusion
  Given an excluded import shows the reason Duplicate
  When a bookkeeper confirms Restore
  Then the import returns to Unreviewed without posting or matching
  And history retains Duplicate and the restoration actor and time
```
