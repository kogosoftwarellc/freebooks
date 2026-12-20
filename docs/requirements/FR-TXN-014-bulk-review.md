---
id: FR-TXN-014
status: proposed
priority: should
module: txn
---
# Bulk review actions

## Rules
- Allow reviewers to select explicit rows on the current page for categorization or exclusion. Clear selection on filter or page changes. Preview each amount, proposed category or exclusion reason and eligibility before confirmation.
- Apply FR-TXN-012 and the same checks as individual reviews to every item. Require a reason for exclusion. Skip ineligible or stale rows and report each outcome. Audit each success separately and make retries idempotent per item.

## Acceptance criteria
```gherkin
Scenario: Selection changes before confirmation
  Given a reviewer previews two eligible expenses for one category
  And another reviewer matches one expense
  When the reviewer confirms the batch and retries it
  Then the unchanged expense is posted once and the matched expense is skipped
  And the results identify both outcomes

Scenario: Bulk exclusion
  Given two eligible rows are selected
  When a reviewer confirms exclusion with a reason
  Then both retain the reason and separate audit events without posting
```
