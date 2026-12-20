---
id: FR-REC-001
status: proposed
priority: must
module: rec
---
# Bank reconciliation

## Rules
Capture account, statement end date, opening and closing balances. Carry forward the previous reconciled close when available. Select cleared posted bank lines, including outstanding items from earlier dates. For bank assets compute opening plus cleared debits less cleared credits. Finalize only at zero difference. Record statement, selected IDs, actor and time. Prevent reuse of cleared lines. Imported evidence alone cannot clear.

## Acceptance criteria
```gherkin
Scenario: Outstanding payment
  Given opening is 100.00 USD with a cleared 40.00 debit and uncleared 10.00 credit
  When the reviewer finalizes against 140.00 USD
  Then only the debit clears and the credit remains outstanding

Scenario: Difference
  Given the calculated close is 140.00 USD
  When the reviewer tries to finalize at 139.00 USD
  Then finalization fails and the 1.00 difference is visible
```
