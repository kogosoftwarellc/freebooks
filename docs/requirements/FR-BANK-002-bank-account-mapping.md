---
id: FR-BANK-002
status: verified
priority: must
module: bank
---
# Bank account mapping

## Rules
Map each CSV or connected bank account to an explicit ledger account in the same organization before posting. Preserve prior posting links when mappings change.

## Acceptance criteria
```gherkin
Scenario: Missing mapping
  Given an import has no mapped ledger account
  When a user attempts to post it
  Then the import stays in review with a mapping prompt

Scenario: Wrong organization
  Given a connection belongs to A
  When a user selects a checking account from B
  Then the mapping is rejected
```
