---
id: FR-TXN-015
status: verified
priority: should
module: txn
---
# Duplicate detection

## Rules
- Reuse provider identities under FR-BANK-001 and file retry rules under FR-TXN-008. Preserve distinct rows within a file.
- Across files or between CSV and a feed, flag distinct imports for the same organization and bank account with equal date, signed amount and currency. Show both sources and descriptions for comparison. Never merge, exclude or post based on similarity alone.
- A reviewer can dismiss the warning for a pair as distinct or explicitly exclude an eligible duplicate under FR-TXN-007. Audit the decision and retain it on unchanged retries.

## Acceptance criteria
```gherkin
Scenario: Overlapping sources
  Given a CSV row and a provider import share account, date, signed amount and currency
  When the reviewer opens the warning
  Then both records are available for comparison with their original sources
  And neither is automatically excluded or posted

Scenario: Legitimate repeated expenses
  Given a reviewer marked two similar imports as distinct
  When the same evidence is imported again
  Then both records remain and the dismissed warning stays closed
```
