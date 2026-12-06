# MAHSR Connect

MAHSR Connect is Srajan's NavUtkarsh × Leo Hackathon 2026 project for Problem Statement 01, Transport and Mobility. It is planned as a passenger companion for the Mumbai–Ahmedabad High-Speed Rail corridor.

## Project status

The [repository audit and roadmap](docs/phase-0-audit.md) record the starting point and phase gates. Phase 3 adds Supabase authentication, the PostgreSQL schema and a local public document store. Railway screens continue to use simulated data.

| Topic | Documents |
| --- | --- |
| Product and interface | [Requirements](docs/prd.md), [design](docs/design.md) |
| System and tooling | [Architecture](docs/architecture.md), [technology stack](docs/techstack.md) |
| Identity and privacy | [Authentication](docs/auth.md), [security](docs/security.md) |
| Persistence and interfaces | [Database](docs/database.md), [data stores](docs/data-stores.md), [API](docs/api.md) |
| Version control and CI | [GitHub workflow](docs/githubactions.md) |

## Frontend preview

Phase 2 provides 13 responsive screens backed by shared sample data. Journey planning, result filters, coach selection and confirmation demonstrate navigation and UI states. For real account flows, follow the [local Supabase setup](docs/auth.md#phase-3-implementation-and-local-verification). Booking persistence, ticket issuance and live updates are scheduled for later phases.

Use Node.js 24 and npm to run the frontend.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite on your development machine. In Codex Cloud, use the private HTTP preview for port 3000.

```sh
npm run lint
npm run build
npx playwright install chromium
npm run test:e2e
```

With system Chromium, run `CHROMIUM_PATH=/usr/bin/chromium npm run test:e2e`. Playwright starts Vite or reuses the running frontend. The demo uses an illustrative generated train image.
