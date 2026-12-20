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

- Request 90 days of available history on initial sync. Show the requested range and any provider-reported coverage limits.
- Owners and bookkeepers can refresh a connection from FR-BANK-003. Show progress, coalesce concurrent requests for the same connection and resume from the last committed cursor on retry. Update last success only after completing the sync.
- Apply FR-TXN-013 to pending items, settlements, changes and removals.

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

Scenario: Concurrent manual refresh
  Given an initial request for 90 days of history is in progress
  When a second reviewer requests a refresh of the same connection
  Then both see the same sync in progress and only one sync runs
```

## Open questions
Handling changed bank account identifiers; retention and deletion policy.
