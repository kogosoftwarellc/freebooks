# Proposed monorepo layout

```text
freebooks/
├── AGENTS.md
├── README.md
├── docs/
│   ├── requirements/       # Atomic, testable product requirements
│   ├── architecture/       # Invariants, boundaries, data model
│   ├── decisions/          # ADRs for significant choices
│   └── templates/          # Requirement template
├── apps/
│   ├── web/                # React Router (Data Mode) and Vite
│   └── api/                # Node.js, Express, express-openapi, Better Auth
├── packages/
│   ├── accounting/         # Ledger, chart of accounts, posting
│   ├── banking/            # Plaid client, sync, imports
│   ├── persistence/       # Repository and transaction interfaces
│   ├── db-sqlite/         # SQLite plugin, migrations, auth database integration
│   └── shared/             # Shared schemas/types
└── tests/
    ├── contracts/         # Shared database plugin tests
    ├── e2e/               # Playwright browser workflows
    └── acceptance/        # Cross-module requirement tests
```

This is the planned structure. See [ADR-002](../decisions/ADR-002-technology-stack.md) for framework choices and feature conventions. Keep tests near implementations too, and cross-module acceptance tests in `tests/acceptance`.
