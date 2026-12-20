# ADR-002: Application technology stack

Status: proposed

## Context

FreeBooks has a React interface and a separate Node.js API. Contributors and coding agents should be able to trace a change from a screen to its API operation and tests. Database engines should be replaceable without changing accounting rules.

## Application structure

Use strict TypeScript for the web app, API, packages, plugins, and tests. Follow the [repository layout](../architecture/repository-layout.md). Keep accounting rules in the accounting package and enforce them on the server.

### Web

Use React with [React Router in Data Mode](https://reactrouter.com/start/modes) and Vite. Define the route tree explicitly in `apps/web/src/routes.tsx`. Data Mode provides loaders and actions while leaving the build and API separate.

Group each feature's screens, loaders, actions, and component tests under `apps/web/src/features/<feature>/`. For example, to change journal entry creation, follow the route to `features/journal/` and update its form and tests together. Share reusable controls in `src/components/` and typed HTTP calls in `src/api/`. Keep database drivers and server modules out of the browser.

### HTTP and authentication

Use Express on Node.js with [Kogo Software's express-openapi](https://github.com/kogosoftwarellc/open-api) for the business API. Keep the OpenAPI description and operation handlers in `apps/api`. Validate requests against the contract. Handlers check permissions and call application services.

Use Better Auth with email and password for initial sign-in. Store users, accounts, sessions, and verification records in the selected database. Follow the [Express integration](https://better-auth.com/docs/integrations/express) and mount the auth handler at `/api/auth/*` before JSON parsing and business API middleware. Better Auth manages its own endpoints.

A session identifies the user. The API must also verify organization membership and permissions for each protected operation before accessing organization data.

### Database plugins

Define TypeScript repository interfaces and a transaction interface in `packages/persistence`. Application services depend on those interfaces. Register plugins explicitly in `apps/api` and select one when initializing the application. Keep engine-specific SQL, drivers, and migrations inside each plugin.

Start with `packages/db-sqlite`. Each plugin supplies repositories, transaction handling, schema migrations, and a compatible database connection or adapter for Better Auth. Use [Better Auth's SQLite support](https://better-auth.com/docs/adapters/sqlite) for the first plugin. Include the auth schema in migration tests.

Preserve the [accounting invariants](../architecture/accounting-invariants.md) across engines. All repositories participating in a posting must share one transaction, including the idempotency record and any associated categorization. Preserve exact amounts through storage and retrieval. Keep business rules independent of SQLite.

### Verification

- Use Vitest for unit, integration, and requirement acceptance tests. Map each Given/When/Then scenario to an automated test identified by requirement ID.
- Use React Testing Library with Vitest for component interactions and Playwright for browser workflows.
- Run the same Vitest contract suite against each real database plugin. Cover migrations, exact amount round trips, rollback after a partial write, concurrent retries, conflicting idempotency keys, and organization isolation.
- Before adopting the HTTP stack, verify compatible package versions with an integration test covering sign-in, an authenticated OpenAPI operation, validation failure, and denied cross-organization access.

## Consequences

An explicit route table gives agents one starting point for UI changes. Contributors must keep it in sync with feature modules. Each new database engine requires its own migrations, Better Auth integration, and passing contract suite.
