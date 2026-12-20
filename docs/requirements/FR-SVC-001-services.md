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
- Prices use exact decimal or minor units.
- A service may be deactivated without altering historical invoice lines.
- Invoice lines capture a snapshot of description and price at creation time.

## Acceptance criteria
```gherkin
Scenario: Create service
  When a user creates "Software Consulting" at 150.00 USD per hour
  Then it can be selected on a draft invoice

Scenario: Change price
  Given an existing invoice line references a service priced at 150.00 USD
  When the service default price changes to 175.00 USD
  Then the historical invoice line remains 150.00 USD
```
