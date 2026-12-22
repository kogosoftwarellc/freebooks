---
id: FR-SYS-001
status: verified
priority: must
module: sys
---
# First run setup

## Rules
Designate the first user as instance administrator. Guide the first owner through account creation, organization settings, account initialization and optional opening balances. Resume interrupted setup without duplicating records.

## Acceptance criteria
```gherkin
Scenario: Resume setup
  Given an owner has saved their organization and closed setup
  When they return and finish setup
  Then one organization exists with one set of default accounts

Scenario: Protect setup
  Given setup is complete
  When a visitor tries first-owner registration
  Then no second owner is created
```
