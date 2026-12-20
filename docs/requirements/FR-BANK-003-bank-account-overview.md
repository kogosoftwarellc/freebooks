---
id: FR-BANK-003
status: proposed
priority: must
module: banking
---
# Bank account overview

## Rules
- Open **Banking → Accounts** to see the selected organization's bank accounts, currency, current ledger mapping or Unmapped, and unreviewed count. Select a count to open FR-TXN-010 filtered to that account and Unreviewed.
- Show connection status, last successful sync in business time (or Never), and any sanitized sync error. Offer Refresh under FR-BANK-001 to owners and bookkeepers on connected accounts. Keep saved activity available during outages and after disconnect.
- Label file-only accounts CSV only and omit sync controls. Explain how to import or connect an account when none exist.

## Acceptance criteria
```gherkin
Scenario: Review a file-only account
  Given Checking has two unreviewed CSV imports and one excluded import with no feed
  When a reviewer opens Accounts and selects the count of two
  Then only the two unreviewed Checking imports appear

Scenario: Failed refresh
  Given a connected account last synced successfully yesterday
  When today's refresh fails
  Then yesterday's success time remains visible with a safe error and retry option
  And the account's saved transactions remain accessible
```
