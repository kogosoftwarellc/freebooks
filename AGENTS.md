# Agent instructions

Read `README.md`, relevant `docs/requirements/*.md`, `docs/architecture/accounting-invariants.md`, and [ADR-002](docs/decisions/ADR-002-technology-stack.md) before modifying code.

1. Implement only the requirement IDs assigned in the task; do not silently expand scope.
2. Before implementation, identify unresolved assumptions. Ask for decisions when behavior would affect money or ledger correctness.
3. Write automated acceptance tests for every Given/When/Then scenario.
4. Keep Plaid-specific logic in `packages/banking`, never in `packages/accounting`.
5. Keep quantities and unit prices as exact decimals with up to six decimal places. Round each invoice line half up to currency precision. Store line totals, invoice totals, payments and ledger amounts in integer minor units. Follow the organization’s accounting basis in the accounting invariants. Test both cash and accrual for basis-sensitive changes.
6. Preserve an audit trail. Posted entries are immutable; correct with reversing entries.
7. Make imports, webhooks, and posting operations idempotent.
8. Never log Plaid access tokens, credentials, or sensitive bank payloads.
9. Report changed files, requirement IDs, tests run, and any unresolved gaps.
10. Never mark a requirement complete merely because code compiles.

## Requirement status gate

The `status` field in every assigned `docs/requirements/*.md` file is part of the implementation contract.

- Allowed statuses are `proposed`, `implementing`, `implemented`, and `verified`.
- At the start of implementation, change each assigned requirement from `proposed` to `implementing`.
- After implementation and automated acceptance tests exist for every scenario, change the requirement to `implemented`.
- Change a requirement to `verified` only after its acceptance tests pass in the relevant test suite and its end-to-end or cross-module behavior passes when applicable.
- If tests fail, verification is blocked, or a scenario remains unimplemented, leave the requirement at `implementing` (or `implemented` if code is complete but verification is blocked); do not mark it `verified`.
- Never mark a requirement `implemented` or `verified` solely because code compiles or a task was partially completed.
- Keep requirement status changes in the same work as the implementation. Report every assigned requirement ID and its final status.

## Technology conventions

- Use strict TypeScript for application code, packages, and tests.
- Follow the [repository layout](docs/architecture/repository-layout.md) and ADR-002 when adding routes, API operations, and tests.
- Keep database-specific code in adapter plugins. Run the shared contract suite for each adapter you change.
- Use Better Auth for identity and enforce organization access in the API.
