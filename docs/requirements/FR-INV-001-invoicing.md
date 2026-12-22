---
id: FR-INV-001
status: implementing
priority: must
module: invoicing
---
# Issue invoice and record payment

## Goal
Issue an invoice to a customer for billable services and record its settlement.

## Rules
- Follow [invoice rounding](../architecture/accounting-invariants.md#invoice-rounding) for drafts and issued invoices. Snapshot each exact quantity and unit price alongside the rounded line amount. Sum those amounts for the total.
- Issue a draft once with a stable number, issue date, due date, customer details, currency and line snapshots. Preserve issued records.
- Apply the [service invoice posting rules](../architecture/accounting-invariants.md#service-invoice-posting) for the organization's basis. Commit each operation and any resulting journal atomically and idempotently.
- Track unpaid, partially paid, paid and void states. Apply FR-INV-003 for partial receipts and FR-INV-004 for corrections.
- Match imported deposits to existing payments under FR-TXN-004 without posting again.

## Acceptance criteria
```gherkin
Scenario: Round each line before summing
  Given three USD service lines each with quantity 0.5 and unit price 10.01
  When the user issues the invoice
  Then each line is 5.01 USD and the amount due is 15.03 USD
  And the invoice total is stored as 1503 minor units

Scenario: Preserve precision below a rounding boundary
  Given a USD line with quantity 0.500001 and unit price 10.009979
  When the user calculates the draft
  Then the line amount is 5.00 USD

Scenario: Reject excess quantity precision
  Given a draft invoice with quantity 1
  When a user submits quantity 1.0000001
  Then validation fails and the saved quantity remains 1

Scenario: Issue on cash basis
  Given a cash organization and a 200.00 USD service invoice for Acme
  When the invoice is issued in January
  Then it receives a unique number and shows 200.00 outstanding
  And no journal entry is created

Scenario: Receive on cash basis
  Given an unpaid 200.00 USD cash-basis service invoice issued in January
  When 200.00 USD is received in Checking in February
  Then the invoice is paid and February debits Checking and credits Service Revenue by 200.00 USD
  And January revenue remains unchanged

Scenario: Issue on accrual basis
  Given an accrual organization and one 200.00 USD service for Acme
  When the invoice is issued in January
  Then it receives a unique number and January debits Accounts Receivable and credits Service Revenue by 200.00 USD

Scenario: Receive on accrual basis
  Given an unpaid accrual invoice for 200.00 USD
  When 200.00 USD is received in Checking in February
  Then the invoice is paid and February debits Checking and credits Accounts Receivable by 200.00 USD
  And the payment creates no additional revenue
```
