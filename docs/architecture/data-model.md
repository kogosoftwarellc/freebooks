# MVP logical data model

Status: proposed. Start with the [relationship diagrams](entity-relationships.md), [conventions](database-conventions.md) and [adapter contract](database-adapters.md). The [MVP index](../requirements/MVP.md) defines behavior and the [accounting invariants](accounting-invariants.md) govern all writes.

This catalog describes logical records, required links and uniqueness. Common keys and timestamps follow the conventions. A question mark means optional. U(...) means unique within the organization. Each reference is a foreign key unless explicitly described as a historical locator. Physical migrations follow individual features.

## Identity and setup

FR-SYS-001, FR-SYS-002, FR-SYS-003, FR-AUTH-001, FR-AUTH-002, FR-ORG-001, FR-SET-001, NFR-SEC-001, NFR-SEC-002, NFR-SEC-003.

| Global record | Fields and constraints |
| --- | --- |
| Better Auth user, session, account, verification | Use the schema generated for the selected version and options. User ID is the identity reference. Sessions and credentials stay under Better Auth control. |
| instance_settings | Singleton key, setup stage, first administrator user ID, initial organization ID once created. Claim once and resume by stage. |
| recovery_codes | User ID, globally unique digest, consumed_at?. Atomically consume once with password reset and session invalidation. |
| schema_migrations | Plugin-owned version primary key, checksum, applied_at. Include authentication migrations. |

| Record | Fields and constraints |
| --- | --- |
| organizations | Root ID, business name, setup stage. This root supplies the scope key. |
| organization_members | User ID, role (owner, bookkeeper, viewer), revoked_at?. U(user ID). Serialize changes protecting the last active owner. |
| organization_invitations | Invited email, role, inviter member ID, unique token digest, expires_at, accepted_at?, revoked_at?. Consume once with membership creation. |
| organization_settings | Organization ID as primary key, timezone, fiscal start month (1–12), currency code, exponent, basis (cash by default or accrual), locked_through?. Freeze currency and basis after financial activity. |

Instance administration authorizes full backup and restore. Organization membership determines business permissions. A provider connection is optional for every organization.

## Ledger

FR-ACC-001, FR-ACC-002, FR-ACC-003, FR-LED-001, FR-LED-002, FR-LED-003, FR-LED-004, FR-TXN-002, FR-TXN-003.

| Record | Fields and constraints |
| --- | --- |
| ledger_accounts | Code, name, type, parent_account_id?, active. U(code). Parent references another account. Reject self-links and cycles. |
| account_roles | Role key, account_id. U(role key). Bind starter and workflow references independently of editable account names. |
| journal_entries | Effective date, description, payee?, currency, origin kind, posted_at, actor ID. Only committed postings are visible. |
| journal_lines | Entry ID, account ID, position, side, amount_minor, memo?. U(entry ID, position). Amount positive. |
| journal_corrections | Original, reversal and optional replacement entry IDs, reason, actor ID. Unique original and reversal, unique replacement when present. Require distinct entries. |

A journal groups all lines for a single event. Use an opening or transfer origin for those events. A transfer between bank assets uses one journal with two bank lines. Source records below reference their journals directly. A register joins lines to entries and accounts. Derive balances from posted lines, including reversals, without mutable balance columns.

## Sales and receipts

FR-CRM-001, FR-SVC-001, FR-INV-001, FR-INV-002, FR-INV-003, FR-INV-004, FR-INV-005, FR-INV-006.

| Record | Fields and constraints |
| --- | --- |
| customers | Display name, billing address?, email?, contact name?, phone?, archived_at?. |
| services | Name, description?, unit_price_micros, currency, income_account_id?, active. |
| invoice_sequences | Organization ID as primary key, prefix, next number. Serialize allocation with issue. |
| invoices | Customer ID, currency, draft revision. A draft has no issue row. Freeze the invoice and its lines at issue. |
| invoice_lines | Invoice ID, position, service_id?, description, quantity_micros, unit_price_micros, amount_minor, income_account_id required by issue. U(invoice ID, position). Snapshot prices on selection. |
| invoice_issues | Invoice ID, number, issue date, due date, terms, seller and customer snapshots, basis, total_minor, issue_entry_id?. U(invoice ID), U(number). Require a unique issue journal for accrual only. |
| invoice_voids | Issued invoice ID, effective date, actor ID, reason, correction_id required only for accrual. U(invoice ID). |
| payments | Issued invoice ID, receipt date, amount_minor, receiving account ID, receipt entry ID. U(receipt entry ID). Positive amount. |
| payment_allocations | Payment ID, invoice ID, invoice line ID, amount_minor. U(payment ID, invoice line ID). Enforce the same invoice on both parents. Store positive shares for cash receipts. |
| payment_reversals | Payment ID, correction ID. U(payment ID), U(correction ID). Correction must reverse this payment’s entry. |

Payments and voids reference invoice_issues by its unique invoice ID. For cash receipts, sum allocations by the frozen income accounts for journal credits. For accrual receipts, credit the receivable from the issue journal. Derive remaining balances from the issue total and unreversed receipts. Reverse the original allocation without recomputing it. Reject direct void with an applied payment. Derive draft, unpaid, partially paid, paid and void states. For historical aging, include events only through the report date, including the reversal journal’s effective date.

## Bank evidence and matching

FR-BANK-001, FR-BANK-002, FR-TXN-001, FR-TXN-004, FR-TXN-007, FR-TXN-008, FR-TXN-009.

| Record | Fields and constraints |
| --- | --- |
| bank_connections | Provider, external connection ID, encrypted credential reference?, committed cursor?, connection status, sanitized error code?. U(provider, external connection ID). Restrict credentials to banking. |
| bank_accounts | Connection ID and external account ID for provider accounts, both absent for CSV-only accounts. Name, currency. U(connection ID, external account ID) for connected accounts. |
| bank_mappings | Bank account ID, ledger account ID, mapped_at, retired_at?. One current mapping per bank account. Preserve retired mappings. |
| import_batches | Source kind, status, imported_at, connection and cursor range for sync or bank account, file digest and column mapping for CSV. U(bank account ID, file digest) for CSV. |
| bank_transactions | Bank account ID, review state, exclusion reason when excluded. Exactly one origin identity below. |
| provider_transactions | Transaction ID, connection ID, provider transaction ID. U(transaction ID), U(connection ID, provider transaction ID). Account belongs to that connection, which fixes the provider. |
| csv_rows | Batch ID, row position, external_id?, transaction ID. U(batch ID, row position), U(transaction ID). Preserve distinct identical rows. |
| bank_transaction_versions | Transaction ID, revision, batch ID, date, signed amount_minor, currency, payee?, description, source status including removed. U(transaction ID, revision). Preserve previous normalized evidence. |
| bank_transaction_matches | Transaction ID, evidence revision, mapping ID, journal line ID, confirmed_by, confirmed_at, retired_at?, retirement reason?. At most one active match per transaction and per line. |

Use the latest evidence revision for review. A match references the exact version and mapping used. Confirm the same bank account, mapped ledger account, amount, currency and direction. Corrections to evidence preserve prior matches and flag discrepancies for review. A transfer can have two matches on different lines. Exclusion preserves origin identity. No import creates a posting automatically.

## Reconciliation

FR-REC-001, FR-RPT-005.

| Record | Fields and constraints |
| --- | --- |
| reconciliations | Ledger account ID, statement end date, opening_minor, closing_minor, prior reconciliation ID?, finalized_at?, reviewer ID on completion. U(account ID, end date) for finalized statements. Prior statement belongs to the same account. |
| reconciliation_openings | First reconciliation ID, account ID, opening journal line ID. U(account ID), U(opening line ID), U(reconciliation ID). Enforce the same account and require an opening entry. |
| reconciliation_items | Reconciliation ID, account ID, journal line ID, disposition (cleared or outstanding). U(reconciliation ID, line ID). Enforce matching account on both parents. |
| cleared_lines | Journal line ID, reconciliation ID, cleared_at. U(journal line ID). Reference the corresponding cleared item in a finalized statement. |

When the first statement starts with a posted opening balance, link the account’s opening line and verify its signed amount equals opening_minor. Exclude this line from cleared and outstanding activity for all statements. Enforce mutual exclusion with cleared_lines in both write paths. Keep the line in the general ledger.

Snapshot outstanding items as well as cleared ones. A later clearance leaves the earlier report unchanged. Carry forward the previous close and include eligible older outstanding lines. For a bank asset require opening plus newly cleared debits less newly cleared credits to equal closing. Save finalization and all clearance claims atomically.

## History and derived views

FR-AUD-001, FR-RPT-001, FR-RPT-002, FR-RPT-003, FR-RPT-004, FR-RPT-006, FR-DATA-002, NFR-OBS-001.

| Record | Fields and constraints |
| --- | --- |
| audit_events | Actor user ID or system identity, occurred_at, action, subject kind and ID, related IDs, reason?, sanitized changes, correlation ID. Append-only historical locators. |
| idempotency_keys | Operation, client key, canonical request digest, result kind and ID, committed_at. U(operation, client key). Resolve the historical result locator within the authorized organization. |

Trial balance, profit and loss, balance sheet and transaction detail use posted entries only. Determine prior and current fiscal earnings once using organization settings. Join contributing lines for drill-down. Aging uses dated invoice activity even on cash basis. Render PDF invoices from snapshots. CSV reports reuse the same filters and exact amounts. Export organization data with stable references, excluding credentials and other organizations. Diagnostic logs remain separate from financial history.

## Decisions still needed

Follow [unresolved accounting cases](accounting-invariants.md#scope-and-unresolved-cases) and [bank sync questions](../requirements/FR-BANK-001-plaid-sync.md#open-questions). The model records evidence and historical links without inferring how to post those cases.
