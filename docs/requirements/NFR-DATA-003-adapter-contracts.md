---
id: NFR-DATA-003
status: implemented
priority: must
module: data
---
# Adapter contracts

## Rules
Run the same Vitest suite against each real plugin for exact amounts, isolation, rollback, concurrent retries, migrations and authentication.

## Acceptance criteria
```gherkin
Scenario: Reject broken plugin
  Given a plugin fails the rollback test
  When the contract suite runs
  Then the suite fails and identifies the plugin and violated guarantee
```
