# Agent instructions

Read `README.md`, relevant `docs/requirements/*.md`, `docs/architecture/accounting-invariants.md`, and [ADR-002](docs/decisions/ADR-002-technology-stack.md) before modifying code.

1. Implement only the requirement IDs assigned in the task; do not silently expand scope.
2. Before implementation, identify unresolved assumptions. Ask for decisions when behavior would affect money or ledger correctness.
3. Write automated acceptance tests for every Given/When/Then scenario.
4. Keep Plaid-specific logic in `packages/banking`, never in `packages/accounting`.
5. Use decimal/integer minor-unit money representations, never binary floating point for posted amounts.
6. Preserve an audit trail. Posted entries are immutable; correct with reversing entries.
7. Make imports, webhooks, and posting operations idempotent.
8. Never log Plaid access tokens, credentials, or sensitive bank payloads.
9. Report changed files, requirement IDs, tests run, and any unresolved gaps.
10. Never mark a requirement complete merely because code compiles.

## Technology conventions

- Use strict TypeScript for application code, packages, and tests.
- Follow the [repository layout](docs/architecture/repository-layout.md) and ADR-002 when adding routes, API operations, and tests.
- Keep database-specific code in adapter plugins. Run the shared contract suite for each adapter you change.
- Use Better Auth for identity and enforce organization access in the API.
