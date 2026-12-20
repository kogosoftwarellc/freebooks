-- Better Auth 1.7.31, default email/password schema.
create table "user" (
  "id" text not null primary key,
  "name" text not null,
  "email" text not null unique,
  "emailVerified" integer not null,
  "image" text,
  "createdAt" date not null,
  "updatedAt" date not null
);

create table "session" (
  "id" text not null primary key,
  "expiresAt" date not null,
  "token" text not null unique,
  "createdAt" date not null,
  "updatedAt" date not null,
  "ipAddress" text,
  "userAgent" text,
  "userId" text not null references "user" ("id") on delete cascade
);

create table "account" (
  "id" text not null primary key,
  "accountId" text not null,
  "providerId" text not null,
  "userId" text not null references "user" ("id") on delete cascade,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" date,
  "refreshTokenExpiresAt" date,
  "scope" text,
  "password" text,
  "createdAt" date not null,
  "updatedAt" date not null
);

create table "verification" (
  "id" text not null primary key,
  "identifier" text not null,
  "value" text not null,
  "expiresAt" date not null,
  "createdAt" date not null,
  "updatedAt" date not null
);

create index "session_userId_idx" on "session" ("userId");

create index "account_userId_idx" on "account" ("userId");

create index "verification_identifier_idx" on "verification" ("identifier");

-- Instance and organization setup
CREATE TABLE organizations (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  business_name TEXT NOT NULL,
  setup_stage TEXT NOT NULL
) STRICT;

CREATE TABLE instance_settings (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  setup_stage TEXT NOT NULL,
  administrator_id TEXT NOT NULL REFERENCES "user"(id),
  initial_organization_id TEXT,
  CHECK (id = 'instance'),
  FOREIGN KEY (initial_organization_id) REFERENCES organizations(id)
) STRICT;

CREATE TABLE recovery_codes (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  user_id TEXT NOT NULL REFERENCES "user"(id),
  digest TEXT NOT NULL,
  consumed_at TEXT,
  UNIQUE (digest)
) STRICT;

CREATE TABLE organization_members (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  user_id TEXT NOT NULL REFERENCES "user"(id),
  role TEXT NOT NULL CHECK (role IN ('owner', 'bookkeeper', 'viewer')),
  revoked_at TEXT,
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, user_id)
) STRICT;

CREATE TABLE organization_invitations (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  email TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'bookkeeper', 'viewer')),
  inviter_id TEXT NOT NULL,
  token_digest TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  accepted_at TEXT,
  revoked_at TEXT,
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, inviter_id) REFERENCES organization_members(organization_id, id),
  UNIQUE (token_digest)
) STRICT;

CREATE TABLE organization_settings (
  organization_id TEXT PRIMARY KEY REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  timezone TEXT NOT NULL,
  fiscal_start_month INTEGER NOT NULL,
  currency TEXT NOT NULL,
  currency_exponent INTEGER NOT NULL,
  basis TEXT NOT NULL DEFAULT 'cash' CHECK (basis IN ('cash', 'accrual')),
  locked_through TEXT,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  CHECK (fiscal_start_month BETWEEN 1 AND 12),
  CHECK (currency_exponent >= 0),
  UNIQUE (organization_id, currency)
) STRICT;

-- Ledger. Insert lines first inside a transaction, then seal with the entry.
CREATE TABLE ledger_accounts (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('asset', 'liability', 'equity', 'income', 'expense')),
  parent_account_id TEXT,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, code),
  FOREIGN KEY (organization_id, parent_account_id) REFERENCES ledger_accounts(organization_id, id),
  CHECK (parent_account_id <> id)
) STRICT;

CREATE TABLE account_roles (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  role_key TEXT NOT NULL,
  account_id TEXT NOT NULL,
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, role_key),
  FOREIGN KEY (organization_id, account_id) REFERENCES ledger_accounts(organization_id, id)
) STRICT;

CREATE TABLE journal_entries (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  effective_date TEXT NOT NULL,
  description TEXT NOT NULL,
  payee TEXT,
  currency TEXT NOT NULL,
  origin_kind TEXT NOT NULL,
  posted_at TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES "user"(id),
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, currency) REFERENCES organization_settings(organization_id, currency)
) STRICT;

CREATE TABLE journal_lines (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  entry_id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position > 0),
  side TEXT NOT NULL CHECK (side IN ('debit', 'credit')),
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  memo TEXT,
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, entry_id, position),
  UNIQUE (organization_id, account_id, id),
  FOREIGN KEY (organization_id, entry_id) REFERENCES journal_entries(organization_id, id) DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY (organization_id, account_id) REFERENCES ledger_accounts(organization_id, id)
) STRICT;

CREATE TABLE journal_corrections (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  original_entry_id TEXT NOT NULL,
  reversal_entry_id TEXT NOT NULL,
  replacement_entry_id TEXT,
  reason TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES "user"(id),
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, original_entry_id),
  UNIQUE (organization_id, reversal_entry_id),
  UNIQUE (organization_id, replacement_entry_id),
  FOREIGN KEY (organization_id, original_entry_id) REFERENCES journal_entries(organization_id, id),
  FOREIGN KEY (organization_id, reversal_entry_id) REFERENCES journal_entries(organization_id, id),
  FOREIGN KEY (organization_id, replacement_entry_id) REFERENCES journal_entries(organization_id, id),
  CHECK (original_entry_id <> reversal_entry_id),
  CHECK (replacement_entry_id NOT IN (original_entry_id, reversal_entry_id))
) STRICT;

-- Sales
CREATE TABLE customers (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  display_name TEXT NOT NULL,
  billing_address TEXT,
  email TEXT,
  contact_name TEXT,
  phone TEXT,
  archived_at TEXT,
  UNIQUE (organization_id, id)
) STRICT;

CREATE TABLE services (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  name TEXT NOT NULL,
  description TEXT,
  unit_price_micros INTEGER NOT NULL,
  currency TEXT NOT NULL,
  income_account_id TEXT,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, currency) REFERENCES organization_settings(organization_id, currency),
  FOREIGN KEY (organization_id, income_account_id) REFERENCES ledger_accounts(organization_id, id),
  CHECK (unit_price_micros >= 0)
) STRICT;

CREATE TABLE invoice_sequences (
  organization_id TEXT PRIMARY KEY REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  prefix TEXT NOT NULL,
  next_number INTEGER NOT NULL CHECK (next_number > 0)
) STRICT;

CREATE TABLE invoices (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  customer_id TEXT NOT NULL,
  currency TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, customer_id) REFERENCES customers(organization_id, id),
  FOREIGN KEY (organization_id, currency) REFERENCES organization_settings(organization_id, currency)
) STRICT;

CREATE TABLE invoice_lines (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  invoice_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position > 0),
  service_id TEXT,
  description TEXT NOT NULL,
  quantity_micros INTEGER NOT NULL CHECK (quantity_micros > 0),
  unit_price_micros INTEGER NOT NULL,
  amount_minor INTEGER NOT NULL,
  income_account_id TEXT,
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, invoice_id, position),
  UNIQUE (organization_id, invoice_id, id),
  FOREIGN KEY (organization_id, invoice_id) REFERENCES invoices(organization_id, id),
  FOREIGN KEY (organization_id, service_id) REFERENCES services(organization_id, id),
  FOREIGN KEY (organization_id, income_account_id) REFERENCES ledger_accounts(organization_id, id),
  CHECK (unit_price_micros >= 0 AND amount_minor >= 0)
) STRICT;

CREATE TABLE invoice_issues (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  invoice_id TEXT NOT NULL,
  number TEXT NOT NULL,
  issue_date TEXT NOT NULL,
  due_date TEXT NOT NULL,
  terms TEXT NOT NULL,
  seller_snapshot TEXT NOT NULL,
  customer_snapshot TEXT NOT NULL,
  basis TEXT NOT NULL CHECK (basis IN ('cash', 'accrual')),
  total_minor INTEGER NOT NULL,
  issue_entry_id TEXT,
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, invoice_id),
  UNIQUE (organization_id, number),
  UNIQUE (organization_id, issue_entry_id),
  FOREIGN KEY (organization_id, invoice_id) REFERENCES invoices(organization_id, id),
  FOREIGN KEY (organization_id, issue_entry_id) REFERENCES journal_entries(organization_id, id),
  CHECK (total_minor >= 0),
  CHECK ((basis = 'cash') = (issue_entry_id IS NULL))
) STRICT;

CREATE TABLE invoice_voids (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  invoice_id TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES "user"(id),
  reason TEXT NOT NULL,
  correction_id TEXT,
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, invoice_id),
  UNIQUE (organization_id, correction_id),
  FOREIGN KEY (organization_id, invoice_id) REFERENCES invoice_issues(organization_id, invoice_id),
  FOREIGN KEY (organization_id, correction_id) REFERENCES journal_corrections(organization_id, id)
) STRICT;

CREATE TABLE payments (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  invoice_id TEXT NOT NULL,
  receipt_date TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  receiving_account_id TEXT NOT NULL,
  receipt_entry_id TEXT NOT NULL,
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, receipt_entry_id),
  UNIQUE (organization_id, invoice_id, id),
  FOREIGN KEY (organization_id, invoice_id) REFERENCES invoice_issues(organization_id, invoice_id),
  FOREIGN KEY (organization_id, receiving_account_id) REFERENCES ledger_accounts(organization_id, id),
  FOREIGN KEY (organization_id, receipt_entry_id) REFERENCES journal_entries(organization_id, id)
) STRICT;

CREATE TABLE payment_allocations (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  payment_id TEXT NOT NULL,
  invoice_id TEXT NOT NULL,
  invoice_line_id TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, payment_id, invoice_line_id),
  FOREIGN KEY (organization_id, invoice_id, payment_id) REFERENCES payments(organization_id, invoice_id, id),
  FOREIGN KEY (organization_id, invoice_id, invoice_line_id) REFERENCES invoice_lines(organization_id, invoice_id, id)
) STRICT;

CREATE TABLE payment_reversals (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  payment_id TEXT NOT NULL,
  correction_id TEXT NOT NULL,
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, payment_id),
  UNIQUE (organization_id, correction_id),
  FOREIGN KEY (organization_id, payment_id) REFERENCES payments(organization_id, id),
  FOREIGN KEY (organization_id, correction_id) REFERENCES journal_corrections(organization_id, id)
) STRICT;

-- Provider and CSV evidence
CREATE TABLE bank_connections (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  provider TEXT NOT NULL,
  external_connection_id TEXT NOT NULL,
  encrypted_credential_ref TEXT,
  committed_cursor TEXT,
  status TEXT NOT NULL,
  error_code TEXT,
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, provider, external_connection_id)
) STRICT;

CREATE TABLE bank_accounts (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  connection_id TEXT,
  external_account_id TEXT,
  name TEXT NOT NULL,
  currency TEXT NOT NULL,
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, connection_id, external_account_id),
  UNIQUE (organization_id, connection_id, id),
  FOREIGN KEY (organization_id, connection_id) REFERENCES bank_connections(organization_id, id),
  FOREIGN KEY (organization_id, currency) REFERENCES organization_settings(organization_id, currency),
  CHECK ((connection_id IS NULL) = (external_account_id IS NULL))
) STRICT;

CREATE TABLE bank_mappings (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  bank_account_id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  mapped_at TEXT NOT NULL,
  retired_at TEXT,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, bank_account_id, id),
  UNIQUE (organization_id, account_id, id),
  FOREIGN KEY (organization_id, bank_account_id) REFERENCES bank_accounts(organization_id, id),
  FOREIGN KEY (organization_id, account_id) REFERENCES ledger_accounts(organization_id, id)
) STRICT;

CREATE TABLE import_batches (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  source_kind TEXT NOT NULL CHECK (source_kind IN ('csv', 'provider')),
  status TEXT NOT NULL,
  imported_at TEXT NOT NULL,
  connection_id TEXT,
  cursor_start TEXT,
  cursor_end TEXT,
  bank_account_id TEXT,
  file_digest TEXT,
  column_mapping TEXT,
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, bank_account_id, file_digest),
  UNIQUE (organization_id, bank_account_id, id),
  FOREIGN KEY (organization_id, connection_id) REFERENCES bank_connections(organization_id, id),
  FOREIGN KEY (organization_id, bank_account_id) REFERENCES bank_accounts(organization_id, id),
  CHECK (
    (source_kind = 'csv' AND bank_account_id IS NOT NULL AND file_digest IS NOT NULL
      AND column_mapping IS NOT NULL AND connection_id IS NULL)
    OR (source_kind = 'provider' AND connection_id IS NOT NULL AND bank_account_id IS NULL)
  )
) STRICT;

CREATE TABLE bank_transactions (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  bank_account_id TEXT NOT NULL,
  review_state TEXT NOT NULL,
  exclusion_reason TEXT,
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, bank_account_id, id),
  FOREIGN KEY (organization_id, bank_account_id) REFERENCES bank_accounts(organization_id, id),
  CHECK (review_state <> 'excluded' OR exclusion_reason IS NOT NULL)
) STRICT;

CREATE TABLE provider_transactions (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  transaction_id TEXT NOT NULL,
  bank_account_id TEXT NOT NULL,
  connection_id TEXT NOT NULL,
  provider_transaction_id TEXT NOT NULL,
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, transaction_id),
  UNIQUE (organization_id, connection_id, provider_transaction_id),
  FOREIGN KEY (organization_id, bank_account_id, transaction_id) REFERENCES bank_transactions(organization_id, bank_account_id, id),
  FOREIGN KEY (organization_id, connection_id, bank_account_id) REFERENCES bank_accounts(organization_id, connection_id, id)
) STRICT;

CREATE TABLE csv_rows (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  batch_id TEXT NOT NULL,
  bank_account_id TEXT NOT NULL,
  row_position INTEGER NOT NULL CHECK (row_position > 0),
  external_id TEXT,
  transaction_id TEXT NOT NULL,
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, batch_id, row_position),
  UNIQUE (organization_id, transaction_id),
  FOREIGN KEY (organization_id, bank_account_id, transaction_id) REFERENCES bank_transactions(organization_id, bank_account_id, id),
  FOREIGN KEY (organization_id, bank_account_id, batch_id) REFERENCES import_batches(organization_id, bank_account_id, id)
) STRICT;

CREATE TABLE bank_transaction_versions (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  transaction_id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0),
  batch_id TEXT NOT NULL,
  transaction_date TEXT NOT NULL,
  amount_minor INTEGER NOT NULL,
  currency TEXT NOT NULL,
  payee TEXT,
  description TEXT NOT NULL,
  source_status TEXT NOT NULL,
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, transaction_id, revision),
  FOREIGN KEY (organization_id, transaction_id) REFERENCES bank_transactions(organization_id, id),
  FOREIGN KEY (organization_id, batch_id) REFERENCES import_batches(organization_id, id),
  FOREIGN KEY (organization_id, currency) REFERENCES organization_settings(organization_id, currency)
) STRICT;

CREATE TABLE bank_transaction_matches (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  transaction_id TEXT NOT NULL,
  evidence_revision INTEGER NOT NULL CHECK (evidence_revision > 0),
  bank_account_id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  mapping_id TEXT NOT NULL,
  journal_line_id TEXT NOT NULL,
  confirmed_by TEXT NOT NULL REFERENCES "user"(id),
  confirmed_at TEXT NOT NULL,
  retired_at TEXT,
  retirement_reason TEXT,
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, bank_account_id, transaction_id) REFERENCES bank_transactions(organization_id, bank_account_id, id),
  FOREIGN KEY (organization_id, transaction_id, evidence_revision) REFERENCES bank_transaction_versions(organization_id, transaction_id, revision),
  FOREIGN KEY (organization_id, bank_account_id, mapping_id) REFERENCES bank_mappings(organization_id, bank_account_id, id),
  FOREIGN KEY (organization_id, account_id, mapping_id) REFERENCES bank_mappings(organization_id, account_id, id),
  FOREIGN KEY (organization_id, account_id, journal_line_id) REFERENCES journal_lines(organization_id, account_id, id)
) STRICT;

-- Statement history
CREATE TABLE reconciliations (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  account_id TEXT NOT NULL,
  statement_end_date TEXT NOT NULL,
  opening_minor INTEGER NOT NULL,
  closing_minor INTEGER NOT NULL,
  prior_reconciliation_id TEXT,
  finalized_at TEXT,
  reviewer_id TEXT REFERENCES "user"(id),
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, account_id, id),
  FOREIGN KEY (organization_id, account_id) REFERENCES ledger_accounts(organization_id, id),
  FOREIGN KEY (organization_id, account_id, prior_reconciliation_id) REFERENCES reconciliations(organization_id, account_id, id),
  CHECK (prior_reconciliation_id <> id),
  CHECK ((finalized_at IS NULL) = (reviewer_id IS NULL))
) STRICT;

CREATE TABLE reconciliation_openings (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  reconciliation_id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  journal_line_id TEXT NOT NULL,
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, account_id),
  UNIQUE (organization_id, journal_line_id),
  UNIQUE (organization_id, reconciliation_id),
  FOREIGN KEY (organization_id, account_id, reconciliation_id) REFERENCES reconciliations(organization_id, account_id, id),
  FOREIGN KEY (organization_id, account_id, journal_line_id) REFERENCES journal_lines(organization_id, account_id, id)
) STRICT;

CREATE TABLE reconciliation_items (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  reconciliation_id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  journal_line_id TEXT NOT NULL,
  disposition TEXT NOT NULL CHECK (disposition IN ('cleared', 'outstanding')),
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, reconciliation_id, journal_line_id),
  FOREIGN KEY (organization_id, account_id, reconciliation_id) REFERENCES reconciliations(organization_id, account_id, id),
  FOREIGN KEY (organization_id, account_id, journal_line_id) REFERENCES journal_lines(organization_id, account_id, id)
) STRICT;

CREATE TABLE cleared_lines (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  journal_line_id TEXT NOT NULL,
  reconciliation_id TEXT NOT NULL,
  cleared_at TEXT NOT NULL,
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, journal_line_id),
  FOREIGN KEY (organization_id, reconciliation_id, journal_line_id) REFERENCES reconciliation_items(organization_id, reconciliation_id, journal_line_id)
) STRICT;

-- Operational history
CREATE TABLE audit_events (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  actor_id TEXT REFERENCES "user"(id),
  system_identity TEXT,
  occurred_at TEXT NOT NULL,
  action TEXT NOT NULL,
  subject_kind TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  related_ids TEXT,
  reason TEXT,
  changes TEXT,
  correlation_id TEXT NOT NULL,
  UNIQUE (organization_id, id),
  CHECK ((actor_id IS NULL) <> (system_identity IS NULL))
) STRICT;

CREATE TABLE idempotency_keys (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  operation TEXT NOT NULL,
  client_key TEXT NOT NULL,
  request_digest TEXT NOT NULL,
  result_kind TEXT NOT NULL,
  result_id TEXT NOT NULL,
  committed_at TEXT NOT NULL,
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, operation, client_key)
) STRICT;

CREATE UNIQUE INDEX current_mapping ON bank_mappings(organization_id, bank_account_id)
  WHERE retired_at IS NULL;
CREATE UNIQUE INDEX active_match_import ON bank_transaction_matches(organization_id, transaction_id)
  WHERE retired_at IS NULL;
CREATE UNIQUE INDEX active_match_line ON bank_transaction_matches(organization_id, journal_line_id)
  WHERE retired_at IS NULL;
CREATE UNIQUE INDEX statement_close ON reconciliations(organization_id, account_id, statement_end_date)
  WHERE finalized_at IS NOT NULL;
CREATE INDEX journal_entry_lines ON journal_lines(entry_id);
CREATE INDEX invoice_issue_lines ON invoice_lines(invoice_id);
CREATE INDEX member_organizations ON organization_members(user_id, revoked_at);
CREATE INDEX customer_invoices ON invoices(organization_id, customer_id);
CREATE INDEX journal_dates ON journal_entries(organization_id, effective_date, id);
CREATE INDEX invoice_due ON invoice_issues(organization_id, due_date);
CREATE INDEX receipt_dates ON payments(organization_id, receipt_date);
CREATE INDEX bank_review ON bank_transactions(organization_id, review_state, bank_account_id);
CREATE INDEX audit_history ON audit_events(organization_id, subject_kind, subject_id, occurred_at);

CREATE TRIGGER check_posting BEFORE INSERT ON journal_entries
BEGIN
  SELECT RAISE(ABORT, 'period locked') WHERE NEW.effective_date <=
    (SELECT locked_through FROM organization_settings WHERE organization_id = NEW.organization_id);
  SELECT RAISE(ABORT, 'inactive ledger account') WHERE EXISTS (
    SELECT 1 FROM journal_lines l JOIN ledger_accounts a ON l.account_id = a.id
    WHERE l.entry_id = NEW.id AND NOT a.active
  );
  SELECT RAISE(ABORT, 'unbalanced journal') WHERE NOT EXISTS (
    SELECT 1 FROM journal_lines WHERE entry_id = NEW.id AND organization_id = NEW.organization_id
    GROUP BY entry_id HAVING count(*) >= 2
      AND sum(CASE side WHEN 'debit' THEN amount_minor ELSE -amount_minor END) = 0
  );
END;

CREATE TRIGGER check_issue BEFORE INSERT ON invoice_issues
BEGIN
  SELECT RAISE(ABORT, 'incorrect accounting basis') WHERE NEW.basis <>
    (SELECT basis FROM organization_settings WHERE organization_id = NEW.organization_id);
  SELECT RAISE(ABORT, 'invalid invoice lines') WHERE NOT EXISTS (
    SELECT 1 FROM invoice_lines WHERE invoice_id = NEW.invoice_id AND organization_id = NEW.organization_id
    GROUP BY invoice_id HAVING count(income_account_id) = count(*) AND sum(amount_minor) = NEW.total_minor
  );
END;

CREATE TRIGGER opening_link BEFORE INSERT ON reconciliation_openings
BEGIN
  SELECT RAISE(ABORT, 'invalid opening balance') WHERE NOT EXISTS (
    SELECT 1 FROM reconciliations r JOIN journal_lines l ON l.account_id = r.account_id
    JOIN journal_entries e ON e.id = l.entry_id
    WHERE r.id = NEW.reconciliation_id AND l.id = NEW.journal_line_id AND e.origin_kind = 'opening'
      AND r.prior_reconciliation_id IS NULL AND r.finalized_at IS NULL
      AND r.opening_minor = CASE l.side WHEN 'debit' THEN l.amount_minor ELSE -l.amount_minor END
  ) OR EXISTS (SELECT 1 FROM reconciliation_items WHERE journal_line_id = NEW.journal_line_id);
END;

CREATE TRIGGER check_clearance BEFORE INSERT ON cleared_lines
WHEN NOT EXISTS (
  SELECT 1 FROM reconciliation_items i JOIN reconciliations r ON r.id = i.reconciliation_id
  WHERE r.id = NEW.reconciliation_id AND r.finalized_at IS NOT NULL
    AND i.journal_line_id = NEW.journal_line_id AND i.disposition = 'cleared'
)
BEGIN
  SELECT RAISE(ABORT, 'expected finalized cleared item');
END;

CREATE TRIGGER protect_journal_entries_update BEFORE UPDATE ON journal_entries
BEGIN
  SELECT RAISE(ABORT, 'immutable journal_entries');
END;

CREATE TRIGGER protect_journal_entries_delete BEFORE DELETE ON journal_entries
BEGIN
  SELECT RAISE(ABORT, 'immutable journal_entries');
END;

CREATE TRIGGER protect_journal_lines_update BEFORE UPDATE ON journal_lines
BEGIN
  SELECT RAISE(ABORT, 'immutable journal_lines');
END;

CREATE TRIGGER protect_journal_lines_delete BEFORE DELETE ON journal_lines
BEGIN
  SELECT RAISE(ABORT, 'immutable journal_lines');
END;

CREATE TRIGGER protect_journal_corrections_update BEFORE UPDATE ON journal_corrections
BEGIN
  SELECT RAISE(ABORT, 'immutable journal_corrections');
END;

CREATE TRIGGER protect_journal_corrections_delete BEFORE DELETE ON journal_corrections
BEGIN
  SELECT RAISE(ABORT, 'immutable journal_corrections');
END;

CREATE TRIGGER protect_invoice_issues_update BEFORE UPDATE ON invoice_issues
BEGIN
  SELECT RAISE(ABORT, 'immutable invoice_issues');
END;

CREATE TRIGGER protect_invoice_issues_delete BEFORE DELETE ON invoice_issues
BEGIN
  SELECT RAISE(ABORT, 'immutable invoice_issues');
END;

CREATE TRIGGER protect_invoice_voids_update BEFORE UPDATE ON invoice_voids
BEGIN
  SELECT RAISE(ABORT, 'immutable invoice_voids');
END;

CREATE TRIGGER protect_invoice_voids_delete BEFORE DELETE ON invoice_voids
BEGIN
  SELECT RAISE(ABORT, 'immutable invoice_voids');
END;

CREATE TRIGGER protect_payments_update BEFORE UPDATE ON payments
BEGIN
  SELECT RAISE(ABORT, 'immutable payments');
END;

CREATE TRIGGER protect_payments_delete BEFORE DELETE ON payments
BEGIN
  SELECT RAISE(ABORT, 'immutable payments');
END;

CREATE TRIGGER protect_payment_allocations_update BEFORE UPDATE ON payment_allocations
BEGIN
  SELECT RAISE(ABORT, 'immutable payment_allocations');
END;

CREATE TRIGGER protect_payment_allocations_delete BEFORE DELETE ON payment_allocations
BEGIN
  SELECT RAISE(ABORT, 'immutable payment_allocations');
END;

CREATE TRIGGER protect_payment_reversals_update BEFORE UPDATE ON payment_reversals
BEGIN
  SELECT RAISE(ABORT, 'immutable payment_reversals');
END;

CREATE TRIGGER protect_payment_reversals_delete BEFORE DELETE ON payment_reversals
BEGIN
  SELECT RAISE(ABORT, 'immutable payment_reversals');
END;

CREATE TRIGGER protect_bank_transaction_versions_update BEFORE UPDATE ON bank_transaction_versions
BEGIN
  SELECT RAISE(ABORT, 'immutable bank_transaction_versions');
END;

CREATE TRIGGER protect_bank_transaction_versions_delete BEFORE DELETE ON bank_transaction_versions
BEGIN
  SELECT RAISE(ABORT, 'immutable bank_transaction_versions');
END;

CREATE TRIGGER protect_audit_events_update BEFORE UPDATE ON audit_events
BEGIN
  SELECT RAISE(ABORT, 'immutable audit_events');
END;

CREATE TRIGGER protect_audit_events_delete BEFORE DELETE ON audit_events
BEGIN
  SELECT RAISE(ABORT, 'immutable audit_events');
END;

CREATE TRIGGER protect_idempotency_keys_update BEFORE UPDATE ON idempotency_keys
BEGIN
  SELECT RAISE(ABORT, 'immutable idempotency_keys');
END;

CREATE TRIGGER protect_idempotency_keys_delete BEFORE DELETE ON idempotency_keys
BEGIN
  SELECT RAISE(ABORT, 'immutable idempotency_keys');
END;

CREATE TRIGGER protect_cleared_lines_update BEFORE UPDATE ON cleared_lines
BEGIN
  SELECT RAISE(ABORT, 'immutable cleared_lines');
END;

CREATE TRIGGER protect_cleared_lines_delete BEFORE DELETE ON cleared_lines
BEGIN
  SELECT RAISE(ABORT, 'immutable cleared_lines');
END;

CREATE TRIGGER protect_journal_lines_insert BEFORE INSERT ON journal_lines
WHEN EXISTS (SELECT 1 FROM journal_entries WHERE id = NEW.entry_id)
BEGIN
  SELECT RAISE(ABORT, 'immutable journal_lines');
END;

CREATE TRIGGER protect_invoices_update BEFORE UPDATE ON invoices
WHEN EXISTS (SELECT 1 FROM invoice_issues WHERE invoice_id = OLD.id)
BEGIN
  SELECT RAISE(ABORT, 'immutable invoices');
END;

CREATE TRIGGER protect_reconciliations_update BEFORE UPDATE ON reconciliations
WHEN OLD.finalized_at IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'immutable reconciliations');
END;

CREATE TRIGGER protect_invoices_delete BEFORE DELETE ON invoices
WHEN EXISTS (SELECT 1 FROM invoice_issues WHERE invoice_id = OLD.id)
BEGIN
  SELECT RAISE(ABORT, 'immutable invoices');
END;

CREATE TRIGGER protect_reconciliations_delete BEFORE DELETE ON reconciliations
WHEN OLD.finalized_at IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'immutable reconciliations');
END;

CREATE TRIGGER protect_invoice_lines_insert BEFORE INSERT ON invoice_lines
WHEN EXISTS (SELECT 1 FROM invoice_issues WHERE invoice_id IN (NEW.invoice_id))
BEGIN
  SELECT RAISE(ABORT, 'immutable invoice_lines');
END;

CREATE TRIGGER protect_reconciliation_openings_insert BEFORE INSERT ON reconciliation_openings
WHEN EXISTS (SELECT 1 FROM reconciliations WHERE finalized_at IS NOT NULL AND id IN (NEW.reconciliation_id))
BEGIN
  SELECT RAISE(ABORT, 'immutable reconciliation_openings');
END;

CREATE TRIGGER protect_reconciliation_items_insert BEFORE INSERT ON reconciliation_items
WHEN EXISTS (SELECT 1 FROM reconciliations WHERE finalized_at IS NOT NULL AND id IN (NEW.reconciliation_id))
  OR EXISTS (SELECT 1 FROM reconciliation_openings WHERE journal_line_id = NEW.journal_line_id)
BEGIN
  SELECT RAISE(ABORT, 'immutable reconciliation_items');
END;

CREATE TRIGGER protect_invoice_lines_update BEFORE UPDATE ON invoice_lines
WHEN EXISTS (SELECT 1 FROM invoice_issues WHERE invoice_id IN (OLD.invoice_id, NEW.invoice_id))
BEGIN
  SELECT RAISE(ABORT, 'immutable invoice_lines');
END;

CREATE TRIGGER protect_reconciliation_openings_update BEFORE UPDATE ON reconciliation_openings
WHEN EXISTS (SELECT 1 FROM reconciliations WHERE finalized_at IS NOT NULL AND id IN (OLD.reconciliation_id, NEW.reconciliation_id))
BEGIN
  SELECT RAISE(ABORT, 'immutable reconciliation_openings');
END;

CREATE TRIGGER protect_reconciliation_items_update BEFORE UPDATE ON reconciliation_items
WHEN EXISTS (SELECT 1 FROM reconciliations WHERE finalized_at IS NOT NULL AND id IN (OLD.reconciliation_id, NEW.reconciliation_id))
  OR EXISTS (SELECT 1 FROM reconciliation_openings WHERE journal_line_id = NEW.journal_line_id)
BEGIN
  SELECT RAISE(ABORT, 'immutable reconciliation_items');
END;

CREATE TRIGGER protect_invoice_lines_delete BEFORE DELETE ON invoice_lines
WHEN EXISTS (SELECT 1 FROM invoice_issues WHERE invoice_id IN (OLD.invoice_id))
BEGIN
  SELECT RAISE(ABORT, 'immutable invoice_lines');
END;

CREATE TRIGGER protect_reconciliation_openings_delete BEFORE DELETE ON reconciliation_openings
WHEN EXISTS (SELECT 1 FROM reconciliations WHERE finalized_at IS NOT NULL AND id IN (OLD.reconciliation_id))
BEGIN
  SELECT RAISE(ABORT, 'immutable reconciliation_openings');
END;

CREATE TRIGGER protect_reconciliation_items_delete BEFORE DELETE ON reconciliation_items
WHEN EXISTS (SELECT 1 FROM reconciliations WHERE finalized_at IS NOT NULL AND id IN (OLD.reconciliation_id))
BEGIN
  SELECT RAISE(ABORT, 'immutable reconciliation_items');
END;

