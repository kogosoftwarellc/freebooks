# ADR-001: Separate bank feeds from the ledger

Status: proposed

## Decision
The banking integration stores imported provider transactions separately from posted journal entries. Explicit accounting workflows transform reviewed source transactions into immutable balanced ledger postings.

## Consequences
- Plaid changes cannot silently mutate historical books.
- Manual and future bank-provider inputs can reuse the same accounting engine.
- Requires explicit matching and reconciliation workflows.
