# Phases 9 and 10 verification

| Check | Result |
| --- | --- |
| Lint and production build | Passed. The build generated the manifest, icons, service worker and an asset inventory. |
| Browser preview | 15 tests passed across the assistant, language and speech controls, responsive UI, journey and seat selection, simulated booking, QR verification, station routing, boarding and tracking refresh. Speech tests stub browser APIs. |
| Production PWA | Three tests passed, including the two assistant tests and a production-only test for offline station guidance and private navigation fallback. |
| Configured browser and API | Five tests passed against disposable PostgreSQL 17 and the Oracle-style Gunicorn service. Coverage includes the overlapping seat race, authorization, QR issuance and cancellation, station directions, boarding guidance, tracking, persisted alerts, profile updates and the assistant's local fallback. These tests use synthetic Auth sessions. |
| Database policies | Phase 3, 4, 7 and 8 SQL checks passed for owner access, search, boarding and notification deduplication. All migrations and seeds applied to disposable PostgreSQL. |
| Python and Cloudflare relay | Five Python tests and two Node relay tests passed. The gateway tests checked the configured HTTPS origin, body limits, forwarded headers and secret isolation. |

The browser checks cover 320, 768 and 1440 pixel layouts. The main production bundle was approximately 136 kB gzip, and Leaflet tracking loads in a separate chunk. A local Gunicorn sample tracking request returned HTTP 200. These are development observations.

Real Gemini requests, physical microphone and device voice behavior, live SMS delivery, hosted Supabase Realtime WebSocket delivery and deployed OCI/Cloudflare behavior require verification in the target environment. No cloud resources were provisioned in this workspace. See [deployment](deployment.md).
