# Entity relationships

These are focused views of the [logical model](data-model.md). Read each line from left to right. Double bars mean exactly one, a circle means optional and a fork means many. Organization keys on child rows and actor references are omitted for readability. See [database conventions](database-conventions.md) for required scope.

## Access and posting

```mermaid
erDiagram
    auth_users ||--o{ recovery_codes : owns
    auth_users ||--o{ organization_members : joins
    organizations ||--o{ organization_invitations : invites
    organizations ||--|{ organization_members : authorizes
    organizations ||--|| organization_settings : configures
    organizations ||--o{ ledger_accounts : defines
    ledger_accounts o|--o{ ledger_accounts : parents
    ledger_accounts ||--o{ account_roles : fulfills
    ledger_accounts ||--o{ journal_lines : receives
    journal_entries ||--|{ journal_lines : contains
    journal_entries ||--o| journal_corrections : original
    journal_entries ||--o| journal_corrections : reversal
    journal_entries o|--o| journal_corrections : replacement
    organizations ||--o{ audit_events : records
    organizations ||--o{ idempotency_keys : scopes
```

The adapter checks at least two lines per entry and exact balance before commit. The auth_users label represents Better Auth identities.

## Invoicing

```mermaid
erDiagram
    organizations ||--o| invoice_sequences : numbers
    customers ||--o{ invoices : receives
    invoices ||--o{ invoice_lines : contains
    services o|--o{ invoice_lines : supplies
    ledger_accounts o|--o{ invoice_lines : earns
    invoices ||--o| invoice_issues : freezes
    journal_entries o|--o| invoice_issues : accrual
    invoice_issues ||--o| invoice_voids : voided
    journal_corrections o|--o| invoice_voids : reverses
    invoice_issues ||--o{ payments : settles
    journal_entries ||--o| payments : records
    payments ||--o{ payment_allocations : distributes
    invoice_lines ||--o{ payment_allocations : receives
    payments ||--o| payment_reversals : reversed
    journal_corrections ||--o| payment_reversals : links
```

Cash issue creates no journal. Both bases link each payment to one journal. Payment allocations preserve the original cash split.

## Evidence and reconciliation

```mermaid
erDiagram
    bank_connections o|--o{ bank_accounts : supplies
    bank_accounts ||--o{ bank_mappings : maps
    ledger_accounts ||--o{ bank_mappings : targets
    bank_accounts ||--o{ bank_transactions : receives
    bank_transactions ||--o| provider_transactions : identifies
    bank_transactions ||--o| csv_rows : identifies
    import_batches ||--o{ csv_rows : contains
    import_batches ||--o{ bank_transaction_versions : captures
    bank_transactions ||--|{ bank_transaction_versions : preserves
    bank_transaction_versions ||--o{ bank_transaction_matches : confirms
    bank_mappings ||--o{ bank_transaction_matches : resolves
    journal_lines ||--o{ bank_transaction_matches : supports
    ledger_accounts ||--o{ reconciliations : reconciles
    reconciliations ||--o{ reconciliation_items : snapshots
    journal_lines ||--o{ reconciliation_items : appears
    reconciliation_items ||--o| cleared_lines : claims
    reconciliations ||--o| reconciliation_openings : starts
    journal_lines ||--o| reconciliation_openings : anchors
```

Each import has one provider or CSV identity. The opening line for a bank account anchors its first statement. The same line cannot also clear. A statement can close without a provider connection.
