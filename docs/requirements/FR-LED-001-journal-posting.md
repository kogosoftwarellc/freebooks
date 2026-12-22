---
id: FR-LED-001
status: verified
priority: must
module: accounting
---
# Post balanced journal entries

## Goal
Post immutable, balanced journal entries that form the accounting system of record.

## Inputs
Organization, effective date, description, unique idempotency key, lines with account ID, debit or credit amount, and currency.

## Rules
- Entry must have at least two lines and balance exactly within a currency.
- Amounts must be positive and exact integer minor units in the organization currency; each line specifies either debit or credit, not both.
- Account IDs must belong to the same organization and be active.
- All lines are committed atomically; no partial postings.
- Repeating the same idempotency key and payload returns the original result; a conflicting payload is rejected.
- Posted entries cannot be edited or deleted; corrections are reversing entries.

## Acceptance criteria
```gherkin
Scenario: Post balanced entry
  Given active Cash and Revenue accounts
  When a user posts a 100.00 USD debit to Cash and a 100.00 USD credit to Revenue
  Then one posted entry with two lines exists
  And total debits equal total credits

Scenario: Reject unbalanced entry
  Given active Cash and Revenue accounts in a USD organization
  When a user posts a 100.00 USD debit and a 99.00 USD credit
  Then the request fails
  And no journal lines are persisted

Scenario: Conflicting retry
  Given a 10.00 USD posting succeeded with key "abc"
  When the same key is reused for a 20.00 USD posting
  Then the request is rejected and the original posting is unchanged

Scenario: Idempotent retry
  Given a posting with key "payment-123" succeeded
  When the identical posting is retried with key "payment-123"
  Then the original journal entry is returned
  And no new journal entry is created
```

## Out of scope
Foreign exchange, tax automation and automatic closing entries. FR-LED-004 governs posting locks.
