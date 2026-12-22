---
id: FR-AUTH-002
status: implemented
priority: must
module: auth
---
# Organization permissions

## Rules
Owners manage membership, invitations, settings and organization exports. Full-instance backups require separate instance administrator privileges. Owners and bookkeepers maintain records, post, reverse and reconcile. Viewers have read-only access to books and reports. Enforce permissions on the server. Preserve at least one owner.

Viewers may read bank account summaries, unposted imports, review history and linked entries within their organization. Only owners and bookkeepers may refresh feeds or perform review actions. Enforce these restrictions in the API.

## Acceptance criteria
```gherkin
Scenario: Read only
  Given a viewer can open the journal
  When they submit a posting directly to the API
  Then the request is denied and no entry exists

Scenario: Invite bookkeeper
  Given an owner invites a bookkeeper to A
  When the recipient accepts the invitation
  Then they may post in A but cannot manage membership

Scenario: Last owner
  Given an organization has one owner
  When that owner tries to remove their own membership
  Then the change is rejected

Scenario: Inspect an unposted import
  Given a viewer can read an unreviewed import
  When the viewer attempts exclusion directly through the API
  Then access is denied and the import remains unreviewed
```
