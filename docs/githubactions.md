# Git and CI workflow

Work on `feature/solo-development`. Review changes before committing, use prefixes such as `docs:`, `feat:`, `fix:`, `test:`, `refactor:`, `chore:` and `ci:`, and record phase verification in the PR description. Push only after Srajan approves and the current branch has been checked. GitHub has `main` configured but Phase 0 found no remote refs. Agree on the initial remote baseline before opening the first PR. Once `main` exists, use pull requests into it and keep history intact.

## Planned workflow

Run CI on pull requests targeting `main` and on branch pushes after publication. Use a Linux runner with read-only contents permissions, the approved Node major version and npm cache keyed by the lockfile. Cancel superseded runs on the same PR. Add these commands once their scripts and tests exist:

```sh
npm ci
npm run lint
npm run test:unit
npm run build
npx playwright install --with-deps chromium
npm run test:e2e
```

Use fixture-backed browser tests initially. Add a local Supabase integration job to test migrations, passenger isolation and booking concurrency. Use synthetic accounts and avoid privileged production credentials in PR jobs. Retain failure traces after checking that they contain only synthetic data. Require passing checks before merge once available.

Phase 10 will configure Vercel's build, SPA rewrites and Supabase auth redirects. Review preview and production configuration separately. Enable public deployment only after explicit approval, then rerun the passenger journey against the deployed application.

See [tech stack](techstack.md) and [roadmap](phase-0-audit.md).
