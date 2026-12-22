---
id: FR-REC-001
status: implementing
priority: must
module: rec
---
# Bank reconciliation

## Rules
Capture account, statement end date, opening and closing balances. Carry forward the previous reconciled close when available. Select cleared posted bank lines, including outstanding items from earlier dates. For bank assets compute opening plus cleared debits less cleared credits. Finalize only at zero difference. Record statement, selected IDs, actor and time. Prevent reuse of cleared lines. Imported evidence alone cannot clear.

Link an existing opening entry through the bank account line to the first statement’s starting balance. Validate that the amount matches. Exclude the linked line from cleared and outstanding activity permanently.

## Acceptance criteria
```gherkin
Scenario: Count a posted opening once
  Given a 1000.00 USD Checking opening debit and a later 40.00 USD deposit
  When the reviewer links the opening to the first statement and clears the deposit
  Then the reconciled close is 1040.00 USD
  And the opening line is absent from cleared and outstanding activity on all statements

Scenario: Outstanding payment
  Given opening is 100.00 USD with a cleared 40.00 debit and uncleared 10.00 credit
  When the reviewer finalizes against 140.00 USD
  Then only the debit clears and the credit remains outstanding

Scenario: Difference
  Given the calculated close is 140.00 USD
  When the reviewer tries to finalize at 139.00 USD
  Then finalization fails and the 1.00 difference is visible
```
