---
id: NFR-API-001
status: implementing
priority: must
module: api
---
# OpenAPI compliance

## Rules
Validate business API requests and test response status and schema against the OpenAPI contract. Better Auth owns its endpoints.

## Acceptance criteria
```gherkin
Scenario: Invalid request
  Given a required property is missing
  When the API receives the request
  Then a documented validation response is returned before any write

Scenario: Response drift
  Given a handler omits a required response field
  When contract tests run
  Then the affected operation fails validation
```
