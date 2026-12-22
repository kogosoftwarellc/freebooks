---
id: NFR-UX-002
status: implementing
priority: must
module: ux
---
# Validation feedback

## Rules
Identify invalid fields, explain corrections and preserve non-sensitive form values on failure.

## Acceptance criteria
```gherkin
Scenario: Correct a form
  Given a journal form contains an invalid amount
  When the user submits it
  Then the amount error is shown beside its field and valid lines remain populated
```
