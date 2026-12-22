---
id: FR-TXN-010
status: verified
priority: must
module: txn
---
# Bank transaction list

## Goal
Open **Banking → Bank transactions** to review imports from [Plaid](FR-BANK-001-plaid-sync.md) and [CSV](FR-TXN-008-csv-import.md) together, even without a live bank connection.

## Rules
- Enforce [organization permissions](FR-AUTH-002-organization-permissions.md) in the API for every page. Scope rows, counts and filter options to the selected organization.
- Show one row per import using its latest revision. Display transaction date, bank account, payee (or a dash if missing), description, signed amount with currency, source, bank status and review status. Show provider changes and removals separately from ledger activity.
- Default to **Unreviewed** across all accounts and dates. Offer **Posted** for [categorized postings](FR-TXN-001-categorize.md), **Matched** for [linked activity](FR-TXN-004-match-bank-activity.md), **Excluded** for [excluded imports](FR-TXN-007-exclude-imports.md) and **All** for the full history. Viewing the list leaves review states and ledger entries unchanged.
- Apply [transaction search](FR-TXN-009-transaction-search.md) before pagination. Sort by transaction date descending, then import ID ascending. Show 50 rows per page with Previous and Next. Retain filters across pages and return to page one when a filter changes.
- Distinguish loading, no imports, no matching results and load failure. Offer All for an empty review queue, clear filters for an empty search and Retry after failure.

- Show deposits as positive and withdrawals as negative. Show the recorded category when available and link to any associated journal entry. Keep running balances in FR-LED-003.
- Open FR-TXN-011 from each row by pointer or keyboard. Show discrepancy indicators and provide a visible shortcut from the default queue to all flagged imports regardless of review status (FR-TXN-013).

## Acceptance criteria
```gherkin
Scenario: Open the shared queue
  Given Checking has an unreviewed CSV withdrawal and an unreviewed Plaid deposit
  And the organization also has posted, matched and excluded imports
  When a bookkeeper opens Banking → Bank transactions
  Then only the two unreviewed imports appear with their sources and signed amounts
  And no review state or journal entry changes

Scenario: Inspect history
  Given a matched import has a later provider revision reporting removal
  When the reviewer selects All
  Then the import appears once with bank status Removed and review status Matched
  And posted and excluded imports are also visible with their review statuses

Scenario: Page through filtered results
  Given 51 unreviewed Checking imports share a date and Savings has other imports
  When the reviewer filters by Checking and selects Next
  Then only the last Checking import in ascending ID order appears
  And changing the account to Savings returns to the first page of Savings results

Scenario: Distinguish empty results
  Given the organization has only excluded imports
  When the reviewer opens the default queue
  Then the list says there are no unreviewed transactions and offers All
  And selecting All reveals the excluded imports

Scenario: Recover from a load failure
  Given a filtered request is still loading
  When it fails and the reviewer selects Retry
  Then the same page and filters are requested again with a loading indicator

Scenario: Deny access across organizations
  Given a user belongs only to organization A
  When the user requests organization B's bank transaction list through the API
  Then access is denied without returning rows, counts or filter options

Scenario: Find a changed posting
  Given a categorized withdrawal of 25.00 USD was later removed by the provider
  When a reviewer follows the discrepancy shortcut from Unreviewed
  Then the row shows -25.00 USD, its category, a warning and the journal link
  And the reviewer can open details using the keyboard
```
