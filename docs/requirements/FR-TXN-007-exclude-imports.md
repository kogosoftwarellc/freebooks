---
id: FR-TXN-007
status: proposed
priority: must
module: txn
---
# Exclude imports

## Rules
Allow a reviewer to exclude an unposted, unmatched import with a reason and restore it to review. Preserve source identity and audit history across syncs.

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
```
