---
id: FR-BANK-001
status: proposed
priority: must
module: banking
---
# Connect bank account and import transactions

## Goal
An authorized user can connect a bank through Plaid Link and import recent transactions for review.

## Rules
- Plaid is optional. Support user-initiated sync without an inbound webhook. Manual bookkeeping works without a connection.
- Server creates Plaid Link tokens; never expose Plaid secrets or access tokens to the browser.
- Store access tokens encrypted and restrict access to the banking integration service.
- Use Plaid's incremental transaction sync with durable cursor handling, including added, modified, and removed items.
- Identify transactions by provider, connection, and provider transaction ID; enforce a database uniqueness constraint.
- Process sync pages and cursor advancement safely so retries cannot lose data.
- An imported transaction is not automatically a posted ledger entry.
- Support disconnect and user-visible sync errors; never log secrets.

## Acceptance criteria
```gherkin
Scenario: Initial import
  Given a user has connected a bank account without a webhook
  When the user requests the initial sync and it completes
  Then imported transactions appear in a review queue
  And none is posted to the ledger automatically

Scenario: Duplicate sync
  Given provider transaction T already exists for a connection
  When a sync returns T again
  Then only one current transaction record exists for T

Scenario: Provider correction
  Given a provider transaction was previously imported
  When Plaid reports it modified or removed
  Then the imported record reflects that status
  And any posted ledger entry remains auditable rather than silently rewritten
```

## Open questions
How much history to request; pending-to-posted matching; handling changed bank account identifiers; retention and deletion policy.
