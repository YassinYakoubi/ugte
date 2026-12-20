# UGTE — Organization Management Platform

A multi-campus, centralized operations platform for research, editorial, creative production, quality review and publishing.

## Stack
- Next.js App Router + TypeScript
- Tailwind CSS
- Supabase Auth, PostgreSQL, RLS and Storage
- Zod validation

## Supabase
Project ref: `kufgwluxlvddabrdnljn` (EU Central).

The initial database migration is applied to the connected Supabase project. Keep future schema changes in `supabase/migrations` and deploy through reviewed migrations.

### Environment
Copy `.env.example` to `.env.local` and provide the Supabase project URL and publishable key. Never expose a service-role/secret key in browser code.

### Local development
```bash
npm install
npm run dev
```

### Verification
```bash
npm run lint
npm run typecheck
npm run build
```

## Initial security model
New Auth users receive the Observer role by a database trigger. Elevated role grants are guarded by RLS and the Super Admin role has a database uniqueness constraint. Authorization is capability-based and scoped to department/campus assignments.

**Bootstrap:** the first Super Admin must be provisioned through a controlled operator-only database process after verifying the intended Auth user ID. Do not expose a public bootstrap endpoint. The unique index prevents a second active Super Admin.

## Product modules
Dashboard, ideas board and submission, research resources, idea evaluations, projects, deliverables and versions, tasks/dependencies, quality reviews, publication distribution, performance evaluation, campuses, departments, memberships, notifications and audit history.

## Current delivery status
The Supabase schema/security foundation is deployed. The repository currently contains the application foundation and architecture documentation; remaining UI workflows, end-to-end authorization tests, storage policies/bucket provisioning and production verification are tracked in `docs/IMPLEMENTATION_STATUS.md`. Do not treat this as production-ready until that checklist is complete.
