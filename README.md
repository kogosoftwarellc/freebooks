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
1. Chart of accounts and accounting engine
2. Manual journal entries and tests
3. Plaid import and deduplication
4. Transaction classification and reconciliation
5. Customers, services, invoices, payments
6. Basic financial reports

A requirement is done only when its acceptance tests pass. Avoid treating these samples as a complete tax or accounting compliance specification.
