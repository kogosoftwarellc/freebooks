# ![](docs/assets/freebooks.svg) FreeBooks

Open-source bookkeeping application. The initial scope is a small-business, double-entry accounting MVP.

## Run locally

Use Node 24.16 or newer on the Node 24 line. Run these commands from the repository root.

```sh
nvm use
npm ci
npm run dev
```

Open [FreeBooks](http://127.0.0.1:3000). On an empty instance, create the administrator account, save the single-use recovery code somewhere private, then sign in. The first successful registration closes public registration. Existing users can sign in, change their password or sign out. Recovery consumes the code and invalidates existing sessions. Invitations and replacement recovery codes are pending.

After signing in, the first administrator sets the business name, time zone, currency, fiscal start month and accounting basis. The wizard defaults to the browser time zone, USD, January and cash accounting. Check these before saving. Settings editing is pending.

Saving creates one organization and its owner membership. If interrupted, sign in again to resume at the account review. Confirm to create Cash, Checking, Accounts Receivable, Accounts Payable, Owner Equity, Service Revenue and General Expense. These accounts start at zero. No opening journal is posted.

The Express server binds to loopback and serves the React app and API together. Use the exact address printed at startup. It automatically migrates `freebooks.sqlite` in the project root. Back up existing books before starting. Set `FREEBOOKS_DB` to use another file and `PORT` to change the port. The optional `.env` file may set these variables and `BETTER_AUTH_SECRET`. Otherwise the server generates a local signing secret in `.freebooks-secret`. Keep that file private and outside the web root.

Run `npm run build` followed by `npm start` to serve compiled assets. Run `npm test` and `npm run typecheck` for unit tests and type checks. After building, run `npx playwright install chromium` then `npm run test:e2e`, or use `CHROME_CHANNEL=chrome npm run test:e2e` with an existing Chrome installation. Browser tests use an isolated in-memory database.

## Dashboard and chart of accounts

After setup, the dashboard shows the organization’s settings, active account count, distribution of all accounts by type and recent changes. Select a type to open a filtered chart. Search by name or code and filter by active status.

Owners and bookkeepers can manage accounts. Viewers have read-only access. Starter accounts and accounts with posted lines retain their type and can be renamed, recoded or deactivated. Only unreferenced accounts can be deleted. Changes are recorded in the organization’s audit history.

## Manual journal

After setup, open **Journal → New entry**. Enter an effective date, description and at least two lines. Select active accounts and specify a positive debit or credit on each line in the business currency. The difference must be zero before posting.

Use **Reverse** to cancel a manual posting or **Correct** to reverse it and post a replacement together. Supply a reason and one open date on or after the original. Follow the links in journal history to trace both sides of a correction. Inactive accounts and matched or reconciled entries require a future correction policy. Opening balances and period-lock administration are separate workflows.

The authenticated endpoint at `/api/organizations/{organizationId}/journal` accepts GET for journal history and POST for manual entries and corrections. Send amounts as integer minor-unit strings. Reuse the same `key` and payload after a lost response to recover the original receipt. The [OpenAPI operations](apps/api/src/journal.ts) describe both payloads.

## Banking

Under **Banking → Accounts**, create a CSV account or connect a bank. Map each account to an active ledger asset before posting. Use **Import CSV** to preview a UTF-8 file with a header, YYYY-MM-DD dates and signed decimal amounts. Use negative amounts for withdrawals and positive amounts for deposits. Select the currency column if present. Files without a currency column use the business currency.

Open **Bank transactions** to filter imports or select a description. Check for an existing line or a transfer before categorizing ordinary expenses and earned income. Paired transfers post on the withdrawal date. Leave unpaid invoice receipts, ambiguous deposits, refunds and unsupported splits in review. Owners and bookkeepers can retire unreconciled matches with a reason. Retirement preserves the journal entry. Changed or removed linked evidence appears under **View discrepancies**.

CSV works offline. For optional Plaid Link, set these server environment variables in the ignored root `.env` and restart the server.

- `PLAID_ENV` accepts `sandbox` or `production`.
- `PLAID_CLIENT_ID` and `PLAID_SECRET` supply the credentials for that environment.
- `PLAID_TOKEN_KEY` must be a separate random 32-byte key encoded as 64 hexadecimal characters. Generate it with `openssl rand -hex 32`. Keep it private and back it up separately from the database. Existing connections need the original key and environment.

Link requests US checking and savings accounts and 90 days of available transactions. Use **Refresh** for incremental updates. **Disconnect** affects the entire connection and keeps imported history. An authenticated GET to `/api/organizations/{organizationId}/banking` returns the first page of unreviewed transactions. Use authenticated JSON POST requests to the same endpoint for filters and commands. Its [operation schemas](packages/shared/src/bank-api.ts) define the commands.

## Proposed technology stack

FreeBooks uses strict TypeScript throughout the planned [monorepo](docs/architecture/repository-layout.md).

- React, React Router (Data Mode), and Vite for the web interface
- Node.js, Express, and `express-openapi` for the API
- Better Auth with database-backed users and sessions
- Pluggable database adapters, starting with SQLite
- Vitest, React Testing Library, and Playwright for tests

See [ADR-002](docs/decisions/ADR-002-technology-stack.md) for the rationale and integration boundaries.

## Source of truth
- `docs/requirements/` contains product behavior and acceptance criteria.
- `docs/architecture/` contains cross-cutting system invariants.
- `docs/decisions/` records architectural decisions.
- `AGENTS.md` tells coding agents how to work.

## Database design

Start with the [logical schema](docs/architecture/data-model.md) and [entity diagrams](docs/architecture/entity-relationships.md). The [database conventions](docs/architecture/database-conventions.md) specify scope and precision. The [adapter contract](docs/architecture/database-adapters.md) describes transaction boundaries and migration order.

## MVP sequence

Start with [the MVP checklist and requirement index](docs/requirements/MVP.md). Cash is the default basis. Owners can select accrual during setup. Both use double-entry accounting. See [accounting invariants](docs/architecture/accounting-invariants.md).

1. Establish database plugin contracts, SQLite, migrations and test fixtures.
2. Set up local authentication, organizations, permissions and business settings.
3. Build the chart of accounts, ledger engine and opening balances.
4. Support manual transactions, transfers, registers, corrections and period locks.
5. Verify financial reports and audit history.
6. Add customers, services, invoices and payments.
7. Add bank file review, matching and reconciliation.
8. Connect optional Plaid synchronization to the same review workflow.
9. Verify exports, backup, restoration and end-to-end workflows.

Apply security, audit and data integrity requirements throughout. A requirement is done only when its automated acceptance tests pass. This MVP does not cover full tax or accounting compliance.

## SQLite migrations

Use Node 24.16 or later on the Node 24 line. The migration runner uses Node's built-in SQLite driver. From the repository root, run the following commands with a database path in an existing directory.

```sh
nvm use
npm ci
npm run db:migrate -- ./freebooks.sqlite
npm run typecheck
npm test
```

The command creates a missing file. Check the path and back up existing books before upgrading. Version 1 creates migration history. [Version 2](packages/db-sqlite/migrations/0002_initial_schema.sql) adds the initial FreeBooks tables and Better Auth 1.7.31 email/password schema. It creates no users or sample books. The application calls `openMigratedDatabase` in `packages/db-sqlite/src/migrate.ts` before serving requests. It returns a writable connection only after a successful upgrade.

For FR-DATA-003, add consecutive, reviewed SQL files under `packages/db-sqlite/migrations/`, such as `0003_feature_name.sql`. Include the directory with the plugin. Keep applied files unchanged and add a new migration for each correction. Check the generated Better Auth schema when choosing the runtime version and include any changes in this sequence. The runner discovers files automatically. SQL generation remains a separate step.

The runner takes a write lock, verifies versions, filenames and checksums, and commits pending scripts and history as one transaction. Scripts must leave transaction control, database attachment and PRAGMAs to the runner. On failure, resolve the mismatch or failed pending script before retrying. Never delete history to bypass a failed check.
