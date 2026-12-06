# Phase 0 repository audit

## Repository and development environment

- Repository: [Srajan05-ui/hackathon](https://github.com/Srajan05-ui/hackathon). The local checkout is at `/workspace/hackathon`.
- The workspace had no usable checkout of the project. An HTTPS clone succeeded and Git reported an empty repository.
- GitHub reports a public, unarchived repository with size zero. GitHub lists no branches. The configured default branch name is `main`, and no remote `main` ref exists.
- The authenticated GitHub CLI account is `Srajan05-ui`. GitHub's repository API reports push permission. No remote write was attempted.
- Installed tools: Git 2.56.1, Node.js v24.22.3, npm 11.19.1, GitHub CLI 2.46.0. Git has a configured author identity.
- The repository had no files, package.json, dependencies, application architecture, tests, CI, migrations, deployment configuration, or documentation. There were no broken project files to repair.

## Phase 0 tree

```text
README.md
docs/
└── phase-0-audit.md
```

## Branch strategy

The local initial commit belongs to `feature/solo-development`. Preserve the existing GitHub default-branch configuration. The repository needs a remote baseline for a normal pull request targeting `main`. Since the brief requires approval before pushes and protects `main` from direct changes, review the first-publication workflow with Srajan before creating any remote refs. Once the baseline is in place, use feature branch commits and reviewed pull requests into `main`. Never force-push or rewrite existing work.

## Proposed architecture

- Use React, Vite, React Router, Tailwind CSS and Lucide for a responsive web client. Organize routes around the passenger journey and share reusable UI and data services. Start with centralized fixtures so screens can be verified before the backend is connected.
- Use Supabase Auth and PostgreSQL for identities, profiles, stations, train runs, coaches, seats, bookings, tickets, notifications and railway events. Apply Row Level Security so passengers can access their own data. Keep privileged keys on the server.
- Search seeded corridor stations and simulated train runs. Validate run, journey segments, seat selection and fare on the server at booking time. Use database transactions and enforce seat inventory for overlapping route segments to prevent double booking. Simulate payment.
- Generate QR tickets from opaque identifiers and keep ticket verification responses minimal. Read dashboard and boarding details from the authenticated booking.
- Use accessible SVG station maps with a weighted route graph and Dijkstra's algorithm. Use Leaflet with OpenStreetMap for corridor tracking. A shared simulation service supplies train position, progress and event timing to tracking, boarding and notifications. Use Supabase Realtime where it suits event delivery.
- Start with a local FAQ. Make Gemini optional behind a server endpoint with a local fallback. Use local i18next translations for English, Hindi, Marathi and Gujarati, plus Web Speech API features with text fallbacks.
- Use Vercel for hosting after approval. Cache the app shell and suitable public station information for offline use. Keep private passenger records out of shared caches. Verify current free-tier limits before activating each external service.

## Sequential implementation roadmap

| Phase | Deliverable | Verification before approval |
| --- | --- | --- |
| 0 | Repository audit, roadmap and local development branch | Inspect remote refs, confirm tool versions and review the local commit |
| 1 | PRD, design, tech stack, auth, security, database, API, GitHub Actions and architecture documents | Trace passenger flows to requirements, data access rules and acceptance criteria |
| 2 | Responsive frontend, shared components and 13 linked screens using fixtures | Verify routes, mobile layouts and the production build |
| 3 | Supabase schema, migrations, auth, profile and access policies | Test registration, login, recovery, session persistence and passenger data isolation |
| 4 | Journey planner and filtered train search with simulated schedules and fares | Test valid and invalid searches against seeded data |
| 5 | Interactive coach and seat selection, simulated payment, booking and history | Test fare validation and concurrent attempts to reserve the same seat |
| 6 | Digital QR tickets, verification and authenticated passenger dashboard | Verify booking-to-ticket and dashboard flows, including print and download |
| 7 | Station directions, accessible routing, platform and coach details, and boarding assistance | Test shortest paths, accessible paths and boarding confirmation |
| 8 | Simulated live tracking and smart notifications | Verify shared location data and notification timing through arrival |
| 9 | Local FAQ, optional Gemini, four languages and voice assistance | Test authorized journey answers, translations and fallbacks |
| 10 | Installable PWA, security and performance testing, and approved Vercel deployment | Run unit, integration and end-to-end tests and record deployment verification |

Pause after each phase for explicit approval. Schedules, fares, layouts and tracking are simulated. Public deployment requires separate approval.

## Verification commands

```sh
cd /workspace/hackathon
git status --short --branch
git branch --show-current
git log -1 --stat
git show --check HEAD
git ls-remote --heads origin
```

An empty result from the last command is expected for the current remote. There is no app, test suite, or production build to run in Phase 0.
