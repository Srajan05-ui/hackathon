# Technology and setup plan

| Layer | Planned tools and purpose |
| --- | --- |
| Frontend | React and TypeScript with Vite, React Router for routes, Tailwind CSS with its Vite plugin, Lucide React for icons. |
| Data and APIs | Supabase JS, Supabase Auth, PostgreSQL migrations, SQL RPC for transactional booking, Edge Functions for ticket verification and optional Gemini, Realtime for journey events. |
| Mapping | Lightweight SVG and graph data indoors. Leaflet, React Leaflet and OpenStreetMap tiles for simulated corridor tracking with visible attribution. |
| Tickets and assistance | `qrcode` for QR rendering, local FAQ, optional Gemini over HTTPS from the backend, i18next with React bindings and local dictionaries, Web Speech API. |
| Quality and deployment | ESLint, Vitest, React Testing Library, Playwright, GitHub Actions and Vercel. |

Use Node 24 for local and CI development, subject to confirming deployment compatibility before Phase 10. Commit the npm lockfile and use `npm ci` in CI. The following are planned commands for Phase 2 and later. Run the Vite scaffolding command in a temporary staging directory and move the required files into the approved checkout so existing docs survive.

```sh
npm create vite@latest mahsr-connect-scaffold -- --template react-ts
npm install react-router-dom tailwindcss @tailwindcss/vite lucide-react
npm install -D vitest @testing-library/react @testing-library/user-event jsdom @playwright/test
npm run dev
npm run build
```

Vite's scaffold provides ESLint. Introduce test dependencies when their checks are wired up. Add `@supabase/supabase-js` in Phase 3, `qrcode` in Phase 6, `leaflet react-leaflet` in Phase 8 and `i18next react-i18next` in Phase 9. Check version compatibility before installing. Development needs Git, Node and npm, and Phase 3 will need Supabase CLI and local container support for database testing. Review free-tier quotas and provider terms before activation, including hosting, authentication emails, Realtime, Gemini and map tiles.

See [CI plan](githubactions.md).
