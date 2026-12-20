# FreeBooks

Open-source bookkeeping application. The initial scope is a small-business, double-entry accounting MVP.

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

Use Node 24.10 or later on the Node 24 line. The migration runner uses Node's built-in SQLite driver. From the repository root, run the following commands with a database path in an existing directory.

```sh
nvm use
npm ci
npm run db:migrate -- ./freebooks.sqlite
npm run typecheck
npm test
```

The command creates a missing file. Check the path and back up existing books before upgrading. Version 1 creates migration history. [Version 2](packages/db-sqlite/migrations/0002_initial_schema.sql) adds the initial FreeBooks tables and Better Auth 1.7.31 email/password schema. It creates no users or sample books. The application will need to call `openMigratedDatabase` in `packages/db-sqlite/src/migrate.ts` before serving requests. It returns a writable connection only after a successful upgrade.

For FR-DATA-003, add consecutive, reviewed SQL files under `packages/db-sqlite/migrations/`, such as `0003_feature_name.sql`. Include the directory with the plugin. Keep applied files unchanged and add a new migration for each correction. Check the generated Better Auth schema when choosing the runtime version and include any changes in this sequence. The runner discovers files automatically. SQL generation remains a separate step.

The runner takes a write lock, verifies versions, filenames and checksums, and commits pending scripts and history as one transaction. Scripts must leave transaction control, database attachment and PRAGMAs to the runner. On failure, resolve the mismatch or failed pending script before retrying. Never delete history to bypass a failed check.
