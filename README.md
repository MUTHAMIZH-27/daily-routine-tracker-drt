# Daily Routine Tracker (DRT)

Daily Routine Tracker (DRT) is a responsive routine-tracking web application and PWA built with React, TypeScript, Tailwind CSS, Vite, and Supabase for personal daily routine tracking and long-term self-improvement (Training Arc beginning January 1, 2027).

## Key Features
- **Dashboard:** Profile overview, today's completion donut chart, active task summary, and average marks.
- **Task:** Target Time, Target Count, and Check Box task types, subtasks, drag-and-drop ordering, live completion/marks preview, and one shared Save Progress button.
- **Overall Performance:** Horizontally scrollable per-task performance cards with uncapped percentage and marks display.
- **History:** Read-only historical snapshots for every calendar day since first login, including empty days and graph inspection.
- **Statistic:** Monthly graph periods, custom date ranges, multi-task comparison charts, and consecutive-zero progression rules.
- **Setting:** Task management, profile editing, six themes, daily refresh time, CSV/JSON export, data deletion, and owner-only account management.
- **Access Modes:** Public user registration, Owner login, Normal User login, and isolated in-memory View Only interactive demo mode.

## Technology Stack
- **Frontend:** React 18, TypeScript, Tailwind CSS, Vite 6, `@dnd-kit`, `lucide-react`
- **Backend:** Supabase (PostgreSQL 17 with RLS, Auth, Deno Edge Functions, private Storage)
- **Testing & CI:** Vitest, Testing Library, GitHub Actions (`.github/workflows/ci.yml`, `.github/workflows/codeql.yml`)
- **Hosting:** Vercel (SPA + HSTS/CSP security headers + PWA service worker)

## Quick Start
```powershell
npm.cmd ci
Copy-Item .env.example .env   # Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY
npm.cmd run dev
```

## Verification Commands
```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

## Documentation
- [FINAL_CLOSURE_REPORT.md](FINAL_CLOSURE_REPORT.md) — Final project closure report, security status, recovery notes, and owner checklist.
- [DRT_SPECIFICATION.md](DRT_SPECIFICATION.md) — Complete technical & product specification.
- [docs/PROJECT_ARCHITECTURE.md](docs/PROJECT_ARCHITECTURE.md) — System architecture, lifecycle, PWA, and Mermaid diagrams.
- [docs/FRONTEND_DOCUMENTATION.md](docs/FRONTEND_DOCUMENTATION.md) — Pages, components, state stores, charts, themes, and validation.
- [docs/BACKEND_DOCUMENTATION.md](docs/BACKEND_DOCUMENTATION.md) — Edge Functions, shared modules, API contracts, and error handling.
- [docs/DATABASE_DOCUMENTATION.md](docs/DATABASE_DOCUMENTATION.md) — Schema, constraints, indexes, triggers, functions, RLS, and Storage.
- [docs/AUTHENTICATION_DOCUMENTATION.md](docs/AUTHENTICATION_DOCUMENTATION.md) — Registration, login, owner setup, JWTs, roles, and SMTP notes.
- [docs/SOURCE_CODE_INDEX.md](docs/SOURCE_CODE_INDEX.md) — Complete file-by-file inventory with exports and responsibilities.
- [docs/DEVELOPMENT_GUIDE.md](docs/DEVELOPMENT_GUIDE.md) — Local setup, testing, Git/PR workflow, deployment, and troubleshooting.
- [docs/SECURITY_DOCUMENTATION.md](docs/SECURITY_DOCUMENTATION.md) — Hardening controls, CORS, rate limiting, audit findings, and backup caveats.
- [docs/setup-and-deployment.md](docs/setup-and-deployment.md) — Environment provisioning and Vercel/Supabase deployment notes.
- [docs/requirements-checklist.md](docs/requirements-checklist.md) — Requirements verification checklist.

## Licence
**Copyright (c) 2026 GMS. All rights reserved.**

This repository is publicly viewable for inspection and reference only. It is governed by a restrictive **proprietary (All Rights Reserved)** licence. You may **not** copy, reuse, modify, create derivative works from, redistribute, republish, sell, or commercially exploit this source code without prior written permission from GMS.

See the [LICENSE](LICENSE) file for the full terms. Third-party dependencies remain under their respective licences.
