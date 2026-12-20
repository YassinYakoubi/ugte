# Implementation status

## Applied to connected Supabase project
- [x] Dedicated project confirmed: initiative-platform (EU Central, PostgreSQL 17)
- [x] Profiles, roles, capabilities, scoped memberships, campuses and departments
- [x] Ideas, resources, evaluations, comments, assignments and history
- [x] Projects, deliverables, immutable version records, tasks and dependencies
- [x] Quality reviews, publication distribution, performance evaluations
- [x] Notifications, activity log and platform settings
- [x] RLS enabled across all application tables
- [x] New Auth user trigger creates profile and Observer role
- [x] Unique partial index enforces at most one active Super Admin

## Repository foundation
- [x] Next.js App Router / TypeScript / Tailwind v4 foundation
- [x] Supabase SSR and browser clients
- [x] Sign-in and registration screens
- [x] Live dashboard counts and recent idea feed
- [x] Environment template and setup documentation

## Not yet verified / remaining
- [ ] Generate and commit the exact remote schema as a versioned migration; currently applied remotely through the Supabase migration API.
- [ ] Implement and test every module screen and mutations: idea board/detail/submission, tasks, production, reviews, publication, campus/department/member administration.
- [ ] Add server actions with Zod validation and explicit capability checks for every mutation.
- [ ] Add transactional workflow transition RPCs with a strict transition graph; current table constraints validate allowed status values but do not yet enforce the complete transition graph.
- [ ] Restrict quality-review update/delete and preserve immutable review decisions.
- [ ] Enforce campus scoping consistently for every child record; current baseline policies are intentionally conservative but require adversarial RLS tests before production.
- [ ] Add private Storage bucket and policies for idea/project uploads.
- [ ] Add Super Admin bootstrap runbook using an out-of-band verified Auth UUID; no account is promoted automatically.
- [ ] Add notification fan-out triggers / Realtime subscriptions.
- [ ] Add calendar, global search, theme switch and mobile navigation.
- [ ] Add automated unit, integration, RLS/IDOR and browser E2E tests.
- [ ] Run install, lint, typecheck and production build in a local environment with lockfile.
- [ ] Verify logo asset; no logo was present in the empty repository.
- [ ] Production deployment and secrets configuration.

**Security note:** the initial migration is a foundation, not a security certification. Review the policies for campus/department scope, reviewer independence, privileged writes, and immutable audit history before inviting real members.
