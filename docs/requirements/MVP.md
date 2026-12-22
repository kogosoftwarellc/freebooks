# FreeBooks MVP

Use this as the implementation and acceptance index. Each requirement status is maintained in its frontmatter from `proposed` through `implementing`, `implemented`, and `verified`. Each must-priority requirement is a release gate. CSV import is recommended for the manual-first milestone. Plaid support is in scope, but connecting a provider is optional. Verify bank review independently with fixtures when no live feed is available.

## End-to-end acceptance

Run this workflow twice in separate organizations, once with the default cash basis and once with accrual. Use USD, a January fiscal start, and the same calendar year. Keep internet access disabled for the manual workflow.

- [ ] Register the first owner, select settings, initialize the chart and add Savings.
- [ ] Open with 1,000.00 in Checking against Owner Equity on January 1.
- [ ] Record 100.00 of direct earned income and a 30.00 expense in Checking. Correct the expense to 20.00 by reversing and replacing it in January. Verify all three expense entries remain traceable.
- [ ] Transfer 200.00 from Checking to Savings in January. Confirm neither income nor expenses changed.
- [ ] Create a customer and service. Issue and download a 500.00 invoice on January 15 due January 31.
- [ ] Receive 200.00 in Checking on February 10. Verify 300.00 remains overdue at February month-end. Receive the final 300.00 on March 10.
- [ ] Match both imported deposits and both transfer sides to the existing entries. Retry import and matching. Verify no additional postings.
- [ ] Link the Checking opening line as the starting balance and exclude it from cleared activity. Reconcile Checking from 1,000.00 to 1,380.00 through March 31. Leave Savings at 200.00. Verify cleared lines, dates, zero difference and the audit trail.
- [ ] Verify the following statement amounts and drill down to source entries. Check that total debits equal credits and assets equal liabilities plus equity.
- [ ] Export financial data, back up, restore into a clean database and repeat the report checks. Verify a user restricted to one organization cannot read the other.
- [ ] Separately verify Plaid sync, retry and provider correction with a simulated provider. Repeat the manual workflow with no provider configured.

| Expected amount (USD) | Cash | Accrual |
| --- | ---: | ---: |
| January profit | 80.00 | 580.00 |
| January closing ledger receivables | 0.00 | 500.00 |
| February profit | 200.00 | 0.00 |
| February closing ledger receivables | 0.00 | 300.00 |
| March profit | 300.00 | 0.00 |
| March closing ledger receivables | 0.00 | 0.00 |
| March closing assets and equity, each | 1,580.00 | 1,580.00 |

## Requirement index

Each linked file defines acceptance scenarios. Implement automated tests under the corresponding ID. The checklist is a cross-module verification plan, not a record of passing tests.

### Functional requirements

- [FR-ACC-001 — Chart of accounts](FR-ACC-001-chart-of-accounts.md)
- [FR-ACC-002 — Default accounts](FR-ACC-002-default-accounts.md)
- [FR-ACC-003 — Opening balances](FR-ACC-003-opening-balances.md)
- [FR-AUD-001 — Audit history](FR-AUD-001-audit-history.md)
- [FR-AUTH-001 — Local authentication](FR-AUTH-001-local-authentication.md)
- [FR-AUTH-002 — Organization permissions](FR-AUTH-002-organization-permissions.md)
- [FR-BANK-001 — Connect bank account and import transactions](FR-BANK-001-plaid-sync.md)
- [FR-BANK-002 — Bank account mapping](FR-BANK-002-bank-account-mapping.md)
- [FR-BANK-003 — Bank account overview](FR-BANK-003-bank-account-overview.md)
- [FR-CRM-001 — Manage customers](FR-CRM-001-customers.md)
- [FR-DATA-001 — Backup and restore](FR-DATA-001-backup-and-restore.md)
- [FR-DATA-002 — Financial data export](FR-DATA-002-financial-data-export.md)
- [FR-DATA-003 — Schema migrations](FR-DATA-003-schema-migrations.md)
- [FR-DATA-004 — Database plugins](FR-DATA-004-database-plugins.md)
- [FR-INV-001 — Issue invoice and record payment](FR-INV-001-invoicing.md)
- [FR-INV-002 — Invoice numbering](FR-INV-002-invoice-numbering.md)
- [FR-INV-003 — Partial payments](FR-INV-003-partial-payments.md)
- [FR-INV-004 — Invoice and payment corrections](FR-INV-004-invoice-and-payment-corrections.md)
- [FR-INV-005 — Printable invoices](FR-INV-005-printable-invoices.md)
- [FR-INV-006 — Payment terms](FR-INV-006-payment-terms.md)
- [FR-LED-001 — Post balanced journal entries](FR-LED-001-journal-posting.md)
- [FR-LED-002 — Journal corrections](FR-LED-002-journal-corrections.md)
- [FR-LED-003 — Account registers](FR-LED-003-account-registers.md)
- [FR-LED-004 — Period locks](FR-LED-004-period-locks.md)
- [FR-ORG-001 — Organizations](FR-ORG-001-organizations.md)
- [FR-REC-001 — Bank reconciliation](FR-REC-001-bank-reconciliation.md)
- [FR-RPT-001 — Basic financial reports](FR-RPT-001-reports.md)
- [FR-RPT-002 — General ledger](FR-RPT-002-general-ledger.md)
- [FR-RPT-003 — Receivables aging](FR-RPT-003-receivables-aging.md)
- [FR-RPT-004 — Transaction detail](FR-RPT-004-transaction-detail.md)
- [FR-RPT-005 — Reconciliation report](FR-RPT-005-reconciliation-report.md)
- [FR-RPT-006 — CSV reports](FR-RPT-006-csv-reports.md)
- [FR-SET-001 — Business settings](FR-SET-001-business-settings.md)
- [FR-SVC-001 — Manage billable services](FR-SVC-001-services.md)
- [FR-SYS-001 — First run setup](FR-SYS-001-first-run-setup.md)
- [FR-SYS-002 — Offline operation](FR-SYS-002-offline-operation.md)
- [FR-SYS-003 — Optional integrations](FR-SYS-003-optional-integrations.md)
- [FR-TXN-001 — Categorize imported bank transaction](FR-TXN-001-categorize.md)
- [FR-TXN-002 — Manual receipts and expenses](FR-TXN-002-manual-receipts-and-expenses.md)
- [FR-TXN-003 — Transfers](FR-TXN-003-transfers.md)
- [FR-TXN-004 — Match bank activity](FR-TXN-004-match-bank-activity.md)
- [FR-TXN-007 — Exclude imports](FR-TXN-007-exclude-imports.md)
- [FR-TXN-008 — CSV import](FR-TXN-008-csv-import.md) (should)
- [FR-TXN-009 — Transaction search](FR-TXN-009-transaction-search.md)
- [FR-TXN-010 — Bank transaction list](FR-TXN-010-bank-transaction-list.md)
- [FR-TXN-011 — Bank transaction details](FR-TXN-011-transaction-details.md)
- [FR-TXN-012 — Transaction review workflow](FR-TXN-012-review-workflow.md)
- [FR-TXN-013 — Bank transaction lifecycle](FR-TXN-013-bank-transaction-lifecycle.md)
- [FR-TXN-014 — Bulk review actions](FR-TXN-014-bulk-review.md) (should)
- [FR-TXN-015 — Duplicate detection](FR-TXN-015-duplicate-detection.md) (should)

### Quality and security requirements

- [NFR-API-001 — OpenAPI compliance](NFR-API-001-openapi-compliance.md)
- [NFR-DATA-001 — Transaction durability](NFR-DATA-001-transaction-durability.md)
- [NFR-DATA-002 — Recovery verification](NFR-DATA-002-recovery-verification.md)
- [NFR-DATA-003 — Adapter contracts](NFR-DATA-003-adapter-contracts.md)
- [NFR-OBS-001 — Diagnostics](NFR-OBS-001-diagnostics.md)
- [NFR-SEC-001 — Session controls](NFR-SEC-001-session-controls.md)
- [NFR-SEC-002 — Organization isolation](NFR-SEC-002-organization-isolation.md)
- [NFR-SEC-003 — Sensitive data](NFR-SEC-003-sensitive-data.md)
- [NFR-UX-001 — Keyboard access](NFR-UX-001-keyboard-access.md)
- [NFR-UX-002 — Validation feedback](NFR-UX-002-validation-feedback.md)

## Backlog outside release gates

| Priority | Reserved IDs and scope |
| --- | --- |
| Should | FR-TXN-005 split transactions, FR-TXN-006 refunds and reimbursements, FR-INV-007 credit notes, FR-RPT-007 cash flow statement |
| Could | FR-INV-008 invoice email, FR-INV-009 recurring invoices, FR-RPT-008 comparative statements |

Defer payroll, inventory, purchase orders, full accounts payable, multiple currencies, sales tax and filing, automated categorization, recurring transactions, online payments, customer portals, budgeting, forecasting and additional database plugins.

See [accounting policies and unresolved cases](../architecture/accounting-invariants.md). Resolve open monetary behavior before implementing affected cases.
