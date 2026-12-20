# ADR-003: Database plugin architecture

Status: proposed

## Decision

Define a single [logical model](../architecture/data-model.md) and [adapter contract](../architecture/database-adapters.md) for the MVP. Implement SQLite first, in feature-sized migrations. Select one registered plugin for the whole application database, including Better Auth. Keep engine-specific queries, connection handling and migrations in the plugin. Leave the ORM choice open.

## Rationale and consequences

Posting, matching, idempotency and audit writes must succeed together. Separate databases for those capabilities would require coordination across commits. Keep related repositories on one transaction and verify every plugin with the same failure and concurrency tests. Each plugin owns its physical constraints and query plans. Adding an engine requires migration and restore testing in addition to repository tests.

Superseding a plugin does not automatically transfer data. FR-DATA-002 defines a financial export, while FR-DATA-001 covers full backup and recovery.
