---
id: FR-CRM-001
status: proposed
priority: must
module: customers
---
# Manage customers

## Goal
Create, edit, list, and archive customers used for invoicing.

## Fields
Display name (required), optional billing address, contact name, email, phone, notes.

## Rules
- Customer belongs to exactly one organization.
- Customer records referenced by invoices are archived rather than deleted.
- Validate email format when supplied; do not require an email address.

## Acceptance criteria
```gherkin
Scenario: Create customer
  Given an authorized user has selected organization A
  When an authorized user saves a customer named "Acme LLC"
  Then that customer appears in their organization's customer list

Scenario: Archive invoiced customer
  Given a customer is referenced by an invoice
  When the user archives the customer
  Then historical invoices still reference the customer
  And the customer is excluded from default active-customer choices
```
