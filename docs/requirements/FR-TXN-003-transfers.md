---
id: FR-TXN-003
status: proposed
priority: must
module: txn
---
# Transfers

## Rules
For a confirmed transfer between distinct active bank asset accounts debit the destination and credit the source once. Link both imported sides to the corresponding lines, even when received separately. Keep ambiguous items in review.

## Acceptance criteria
```gherkin
Scenario: Two feeds
  Given a 100.00 USD Checking withdrawal and Savings deposit are confirmed as one transfer
  When the user posts the transfer
  Then one entry debits Savings and credits Checking by 100.00 USD with both imports linked and no income or expense

Scenario: Later import
  Given the transfer was already recorded manually
  When the user matches its second imported side
  Then the existing entry gains the link without another posting
```
