# Database conventions

These conventions apply to the [logical model](data-model.md) and all plugins. See [ADR-004](../decisions/ADR-004-money-representation.md) and [ADR-005](../decisions/ADR-005-identifier-strategy.md).

## Keys and scope

- Use plural snake_case table names and snake_case columns for application tables. Preserve library-owned names. Every application entity has an immutable UUIDv7 primary key `id` and UTC `created_at` unless an alternate primary key is stated.
- On every organization-owned table include a required `organization_id` referencing organizations.id. Add a unique parent key (organization_id, id). Every reference to another organization-owned table includes organization_id in its foreign key, including optional references and self-links.
- For example, journal_lines (organization_id, account_id) references ledger_accounts (organization_id, id). To enforce a shared invoice, reference both payments and invoice_lines by (organization_id, invoice_id, id) from allocations. Declare matching unique keys on both parents. Repeat this pattern for account- and connection-specific relationships.
- Scope uniqueness rules in the catalog by organization unless explicitly global. Use explicit predicates or dedicated child tables when uniqueness applies only to populated fields. Index child foreign keys and common filters. Avoid relying on how an engine compares nulls.
- Keep global authentication, instance setup and migration metadata separate from organization data. An authenticated identity can have multiple memberships. Scope every business query and command to an authorized organization, including background tasks. Preserve historical actor IDs through membership removal.

## Values and history

- Use ISO calendar dates (YYYY-MM-DD) for effective dates and UTC instants for events. Compute business dates in the organization's timezone. Sort reports by effective date, stable entry ID, then line position.
- Use suffixes `_minor` for monetary integers and `_micros` for exact millionths of units or currency units. Journal amounts are positive magnitudes with a debit or credit side. Bank asset inflows are positive and outflows negative. An ID or amount supplied by a client never establishes authorization.
- Require fields unless marked optional or conditional. Constrain enumerations, positive positions and monetary ranges. Use a revision counter for mutable drafts, mappings and settings when updating from a previously read version.
- Restrict deletion of referenced financial rows. Enforce append-only journal, audit and finalized reconciliation records and immutable issued snapshots. Never cascade deletion from identities, customers, services or imports into books. Use linked correction records. Store only necessary, sanitized audit changes.
- Use indexes beginning with organization_id for journal dates, account activity, invoice due dates, payment dates, bank review queues, statement history and audit subject lookups. Test query plans with representative volumes before adding redundant indexes.
