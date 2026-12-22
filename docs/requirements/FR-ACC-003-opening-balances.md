---
id: FR-ACC-003
status: implementing
priority: must
module: acc
---
# Opening balances

## Rules
Let an owner review and post a dated balanced opening journal with explicit offset accounts. Apply FR-LED-001. Never generate an unexplained balancing line.

## Acceptance criteria
```gherkin
Scenario: Opening journal
  Given Checking and Owner Equity are active
  When the owner confirms a 500.00 USD Checking debit and equal Owner Equity credit
  Then the register opens with 500.00 USD and the trial balance balances

Scenario: Unbalanced opening
  Given opening debits exceed credits
  When the owner submits the balances
  Then nothing is posted and the difference is shown
```
