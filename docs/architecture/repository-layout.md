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
│   ├── web/                # React frontend
│   └── api/                # HTTP API, auth, orchestration
├── packages/
│   ├── accounting/         # Ledger, chart of accounts, posting
│   ├── banking/            # Plaid client, sync, imports
│   └── shared/             # Shared schemas/types
└── tests/
    └── acceptance/        # Cross-module requirement tests
```

Folders for apps and packages are placeholders: select runtime/frameworks before creating scaffolding. Keep tests near implementations too, and cross-module acceptance tests in `tests/acceptance`.
