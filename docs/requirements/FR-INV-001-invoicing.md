---
id: FR-INV-001
status: proposed
priority: must
module: invoicing
---
# Issue invoice and record payment

## Goal
Issue an invoice to a customer for billable services and record its settlement.

## Rules
- Draft invoices are editable; issued invoices have stable numbers and preserved line snapshots.
- Invoice numbers are unique per organization.
- The ledger posting depends on the organization's explicitly selected accounting basis; MVP assumption: accrual accounting.
- Under accrual accounting, issuing an invoice debits Accounts Receivable and credits Service Revenue.
- Recording payment debits the receiving account (or undeposited funds) and credits Accounts Receivable.
- Bank-imported payment matching must not duplicate a payment's ledger posting.
- Partial payments must be represented accurately; overpayments require a separate defined policy.

## Acceptance criteria
```gherkin
Scenario: Issue invoice
  Given customer Acme and a service worth 200.00 USD
  When a user issues an invoice for one unit
  Then the invoice receives a unique number
  And a balanced entry debits Accounts Receivable 200.00 USD
  And credits Service Revenue 200.00 USD

Scenario: Record full payment
  Given an unpaid invoice of 200.00 USD
  When the user records a 200.00 USD payment to Checking
  Then the invoice is marked paid
  And a balanced entry debits Checking 200.00 USD
  And credits Accounts Receivable 200.00 USD
```

## Open questions
Taxes, discounts, partial payments, refunds, cash-basis mode, invoice emailing, PDF rendering.
