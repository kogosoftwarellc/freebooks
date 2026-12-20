---
id: FR-AUTH-001
status: proposed
priority: must
module: auth
---
# Local authentication

## Rules
Use Better Auth with database-backed users and sessions. Support first-owner registration, invited users, sign-in, sign-out and password changes with current credentials. Provide local recovery using a single-use recovery code issued to each user at registration. Store only its digest.

## Acceptance criteria
```gherkin
Scenario: End session
  Given a user has signed in
  When they sign out and retry a protected request with the old session
  Then the API rejects the request

Scenario: Change password
  Given a signed-in user provides the current password
  When they change the password
  Then only the new password works for sign-in

Scenario: Recover offline
  Given an owner has an unused recovery code
  When they reset their password using it
  Then the new password works and the code and prior sessions are invalid
```
