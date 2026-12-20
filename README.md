# UGTE — Organization Management Platform

A centralized multi-campus operations platform for research, editorial, creative production, quality review and publishing.

## Stack
- Next.js 16 App Router + TypeScript
- Tailwind CSS v4
- Supabase Auth, PostgreSQL, RLS and Storage
- Lucide icons

## Connected Supabase project
Project ref: `kufgwluxlvddabrdnljn` (EU Central, PostgreSQL 17).

The initial database foundation is deployed remotely. The remote migration history must still be captured as version-controlled SQL in `supabase/migrations` before a clean rebuild can be reproduced from this repository.

## Environment
Copy `.env.example` to `.env.local` and set the Supabase project URL and publishable key. Never expose a Supabase secret/service-role key in browser code.

## Local development
```bash
npm install
npm run dev
```

## Verification
```bash
npm run lint
npm run typecheck
npm run build
```

A CI workflow is defined under `.github/workflows/ci.yml`; it has not yet completed a run. A package lockfile still needs to be generated and committed.

## First Super Admin
There is intentionally no public bootstrap endpoint or hardcoded credential. Follow [the controlled bootstrap runbook](docs/SUPER_ADMIN_BOOTSTRAP.md) after registering and verifying the intended account.

## Security
See [SECURITY_MODEL.md](docs/SECURITY_MODEL.md). RLS is enabled on every public application table. Security advisor reported no findings, but that is not a substitute for real-account RLS/IDOR testing.

## Current scope and limitations
See [IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md). The repository contains a working application foundation and core idea-to-publication workflows, but is not yet a complete production release.
