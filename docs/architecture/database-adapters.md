# Database adapter contract

FR-DATA-001, FR-DATA-002, FR-DATA-003, FR-DATA-004, NFR-DATA-001, NFR-DATA-002, NFR-DATA-003.

NFR-API-001, NFR-UX-001 and NFR-UX-002 apply at the API or interface boundary. They require no dedicated tables.

## Ownership

Follow [ADR-003](../decisions/ADR-003-database-architecture.md). The API registers and selects a plugin and authorizes the caller. The persistence package defines engine-independent repository and transaction types. The accounting package decides which lines to post. Banking owns provider credentials, sync protocol and conversion to normalized evidence. The SQLite package implements storage, migrations, backup, restore and a compatible Better Auth connection.

## Operations

| Interface | Responsibility |
| --- | --- |
| Plugin lifecycle | Open a known database, inspect schema version, migrate, supply auth storage, close. Fail on unknown plugin, unsupported version or incomplete migration. |
| Instance operations | Serialize first-owner setup, recovery and administrator-only consistent backup and restore. Keep these separate from organization repositories. |
| Scoped read | Supply an authorized organization snapshot for registers, statement drill-down, invoice aging and export. Apply the same scope and cutoffs throughout a report. |
| Scoped transaction | Bind organization, actor and all repositories to one connection and one commit. Roll back on any error. Never expose repositories after the callback. |
| Ledger | Load settings and accounts, append a complete balanced entry, record a linked correction, read journal lines. Expose no posted edit or delete. |
| Sales | Maintain drafts, issue with a number, record receipts and allocations, reverse payments and void through the originating workflow. |
| Banking | Save a batch with durable cursor progress, review evidence, confirm a versioned match and finalize statements. |
| History | Claim operation keys, store stable result references and append audit events within the caller’s transaction. |

## Write protocol

1. Authenticate, authorize and recheck membership in the transaction. Serialize conflicting writes or detect stale revisions and retry the whole transaction. Recheck permissions before returning a replayed result.
2. For retryable commands, claim the organization, operation and key. Compare canonical payload digests using normalized amounts, dates and ordered lines. Return the original result for identical input. Reject a conflicting payload. A failed transaction leaves no claim.
3. Load current prerequisites, including account activity, basis, currency, inclusive lock and applicable source rows. Validate business rules in the owning service. Enforce foreign keys, uniqueness, ranges and immutable records in the plugin.
4. Write the entire operation, audit event and result reference. Commit once. Handle a lost response by replaying the same key. External provider calls occur outside the transaction.

| Contention point | Serialized work and checks |
| --- | --- |
| Journal | Check line count, active accounts, organization, currency and exact totals against current settings. Commit all lines with any correction links. Serialize lock changes against posting. |
| Issue | Check draft revision, allocate number, freeze snapshots and post only for accrual. Reject a second issue even with another key. |
| Payment | Serialize on the invoice. Recompute outstanding, validate dates and overpayment, allocate cash shares and append the receipt journal. Include a confirmed import link when applicable. Serialize void and reversal on the same invoice. |
| Import | Stage pages under a batch. Publish normalized revisions and advance the committed cursor together only after the sync completes. Reject stale cursor updates. Deduplicate webhook deliveries using a stable event identity when available and make resulting sync retries safe independently. |
| Match | Recheck mapping, evidence revision and both active uniqueness claims. Commit the link with any new journal. An existing receipt only needs a link. |
| Reconcile | Serialize per ledger account. Verify prior close or opening anchor, eligible lines, clearance uniqueness and zero difference. Freeze the statement with its item snapshots. |

## SQLite version 2 write order

The [initial schema](../../packages/db-sqlite/migrations/0002_initial_schema.sql) creates the tables together. Implement repository behavior incrementally. Use the runner’s connection settings, including foreign keys and recursive triggers.

- Begin a transaction and allocate the journal ID. Insert all lines first. Their entry reference is deferred until commit. Insert the entry last to check the lock, active accounts, line count and balance. Roll back the whole transaction on any error. SQLite rejects later line inserts and edits. The integer sum guard fails closed on intermediate 64-bit overflow.
- Write draft invoice lines before inserting the issue snapshot. Create the accrual journal first when applicable. Issue freezes the draft. Payment allocation, overpayment validation and permission checks remain service responsibilities.
- Link a first statement’s opening line and save its item snapshot before finalizing. Insert clearance claims after finalization in the same transaction.

## SQLite implementation sequence

1. Introduce migration tracking, connection checks, exact integer binding and auth schema. Enable and verify foreign key enforcement on every connection. Test a clean database and upgrades.
2. Add setup, membership, organization settings, audit and command keys. Test isolation with two organizations sharing account codes.
3. Add ledger constraints and immutability guards. Exercise complete postings, rollbacks, concurrent retries, period locks and corrections.
4. Add sales snapshots, receipts and reversals. Test both bases, rounding and two simultaneous payments exceeding the balance together.
5. Add CSV evidence, matches, reconciliation and provider sync. Verify opening exclusion, transfer legs, cursor rollback and historical reconciliation snapshots.

## Verification and recovery

Run the same Vitest contract suite in tests/contracts against every real plugin. Use independent connections for races. Inject failures between writes and reopen the database to check durability. Include cross-organization and cross-invoice foreign key failures, large integer round trips and rejection of edits to immutable rows. Run the [MVP workflow](../requirements/MVP.md) with both bases.

Back up a consistent database snapshot including identities, schema metadata and all organizations. Record the plugin and schema version and document required external encryption keys separately. Validate an isolated restore before replacement. Check integrity, links, identity access, audit history and exact report totals. Quiesce writers during replacement and retain the previous database on failure. Verify restored permissions before enabling business access.
