---
id: NFR-SEC-003
status: implementing
priority: must
module: sec
---
# Sensitive data

## Rules
Keep credentials, recovery codes, provider tokens and raw bank payloads out of logs and errors. Encrypt stored Plaid access tokens.

## Acceptance criteria
```gherkin
Scenario: Failed sync
  Given a simulated provider failure includes a token and sensitive payload
  When the failure is handled
  Then neither value appears in logs or user-facing errors
```
