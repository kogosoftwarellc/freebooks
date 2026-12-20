# Agent instructions

Read `README.md`, relevant `docs/requirements/*.md`, and `docs/architecture/accounting-invariants.md` before modifying code.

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
