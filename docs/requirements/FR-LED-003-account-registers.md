---
id: FR-LED-003
status: implementing
priority: must
module: led
---
# Account registers

## Rules
Show opening balance, dated lines, debit, credit, running balance and linked source per account. Sort by effective date then stable entry and line identifiers. Include reversals.

## Acceptance criteria
```gherkin
Scenario: Range opening
  Given Checking held 100.00 USD before March
  When a March register includes one 25.00 USD credit
  Then it shows 100.00 opening and 75.00 closing with a link to the entry
```
