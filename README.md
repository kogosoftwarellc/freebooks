# FreeBooks

Open-source bookkeeping application. The initial scope is a small-business, double-entry accounting MVP.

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
