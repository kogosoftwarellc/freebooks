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
