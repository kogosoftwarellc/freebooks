---
id: FR-RPT-003
status: proposed
priority: must
module: rpt
---
# Receivables aging

## Rules
Report unpaid issued invoices by customer as of a date using effective issue, payment, reversal and void dates. Group by current, 1–30, 31–60, 61–90 and over 90 days past due. This operational report includes cash-basis invoices independently of ledger receivables.

## Acceptance criteria
```gherkin
Scenario: Historical aging
  Given a 200.00 USD invoice due March 1 received 80.00 on March 5 and 120.00 on April 1
  When the user runs aging as of March 31
  Then 120.00 appears in the 1–30 day bucket
```
