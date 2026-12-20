# UGTE security model

## Identity
- Supabase Auth is the identity provider.
- A database trigger creates a profile and grants only the Observer role.
- User-editable Auth metadata is never used for authorization.
- Elevated roles are stored in database relations, not frontend state.

## Authorization
- Role-to-permission mapping is capability-based.
- User role grants may be scoped to one department or campus.
- `private.has_permission` reads server-controlled role assignments and checks active account status.
- RLS is enabled for all application tables.
- The Super Admin role has an at-most-one-active unique partial index and a guard against ordinary revocation/deletion.

## Workflow invariants
- Idea status values are constrained and transitions are validated by a database trigger.
- Status history and activity records are written by database triggers.
- Deliverable quality decisions are immutable.
- Reviewers cannot approve their own submitted version.
- A review must refer to a version belonging to the deliverable.
- Publication as published requires an approved review of the current deliverable version.

## Storage
Private bucket: `ugte-assets`, 10 MiB maximum per object, allowlisted image/PDF/text/DOCX MIME types.
Expected paths:
- `ideas/{idea_uuid}/{uploader_uuid}/{filename}`
- `deliverables/{deliverable_uuid}/{uploader_uuid}/{filename}`

## Remaining security work
This is a foundation, not a security certification. Before production:
- Test every policy using separate Observer, Moderator, scoped Department Head, Specialist, Reviewer and Campus Coordinator accounts.
- Audit every child table for parent-scope leakage (idea, project, deliverable and campus).
- Add safe, audited RPCs for role grants, account suspension, department/campus membership and assignment changes.
- Add server-side rate limiting and abuse protection for signup and submissions.
- Test object access and upload MIME/size enforcement using real signed-in accounts.
- Review trigger definer ownership and execute grants in the target environment.
- Add integration tests for invalid workflow transitions and publication bypass attempts.
