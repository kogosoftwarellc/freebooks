---
id: FR-SVC-001
status: proposed
priority: must
module: services
---
# Manage billable services

## Goal
Define reusable services for invoice line items.

## Fields
Name, description, default unit price, currency, optional income account, active status.

## Rules
- Preserve default unit prices as exact decimals with up to six decimal places, including fractions of a currency minor unit. Apply [invoice rounding](../architecture/accounting-invariants.md#invoice-rounding) only after multiplying by quantity.
- A service may be deactivated without altering historical invoice lines.
- Invoice lines capture a snapshot of description and price at creation time.

## Acceptance criteria
```gherkin
Scenario: Create service
  Given a bookkeeper is managing services in a USD organization
  When a user creates "Software Consulting" at 150.00 USD per hour
  Then it can be selected on a draft invoice

Scenario: Preserve a fractional unit price
  Given a service priced at 0.123456 USD per unit
  When a user adds 100 units to a draft invoice
  Then the line preserves the unit price of 0.123456 USD and totals 12.35 USD

Scenario: Reject excess unit price precision
  Given a service priced at 10.01 USD
  When a user tries to change the price to 10.0000001 USD
  Then validation fails and the stored price remains 10.01 USD

Scenario: Change price
  Given an existing invoice line references a service priced at 150.00 USD
  When the service default price changes to 175.00 USD
  Then the historical invoice line remains 150.00 USD
```
