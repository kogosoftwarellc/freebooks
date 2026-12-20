# ADR-005: Record identifiers

Status: proposed

## Decision

Generate UUIDv7 IDs in the application for FreeBooks entities before inserting them. Serialize as canonical lowercase UUID strings. SQLite stores these as text. Plugins may use native representations that round-trip exactly. Preserve Better Auth IDs as opaque values of the configured auth schema. Keep provider identifiers, invoice numbers, account codes and client idempotency keys in separate fields.

## Consequences

A workflow can reference related rows across repositories before commit. IDs survive export and restore. IDs reveal approximate creation time, so use explicit effective dates for accounting and separate credentials for invitations and recovery. Enforce authorization and organization-scoped foreign keys independently of ID uniqueness. Use explicit line positions for allocation ties.
