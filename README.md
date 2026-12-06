# MAHSR Connect

MAHSR Connect is Srajan's NavUtkarsh × Leo Hackathon 2026 project for Problem Statement 01, Transport and Mobility. It is planned as a passenger companion for the Mumbai–Ahmedabad High-Speed Rail corridor.

## Project status

The [repository audit and roadmap](docs/phase-0-audit.md) record the starting point and phase gates. Phases 9 and 10 add the multilingual travel assistant, speech controls, and an installable PWA. See the [Oracle Cloud and Cloudflare deployment guide](docs/deployment.md). The project also supports Supabase email authentication, optional SMS OTP and a public document store.

| Topic | Documents |
| --- | --- |
| Product and interface | [Requirements](docs/prd.md), [design](docs/design.md) |
| System and tooling | [Architecture](docs/architecture.md), [technology stack](docs/techstack.md) |
| Identity and privacy | [Authentication](docs/auth.md), [security](docs/security.md) |
| Persistence and interfaces | [Database](docs/database.md), [data stores](docs/data-stores.md), [API](docs/api.md) |
| Version control and CI | [GitHub workflow](docs/githubactions.md) |
| Release | [Deployment](docs/deployment.md), [test report](docs/testing-report.md) |

## Frontend preview

Without a configured Supabase project, the preview supports sample search, seat selection, simulated checkout, booking history and cancellation in the same browser tab. The sample history stores booking summaries without passenger names. For authenticated booking persistence, follow the [local Supabase setup](docs/auth.md#phase-3-implementation-and-local-verification). The preview also generates one sample QR ticket per selected seat, with placeholder passenger names. With the Python API running, the sample preview also includes accelerated train tracking.

Use Node.js 24, npm and Python 3.10 or newer. Start the application API and frontend in separate terminals.

```sh
npm ci
npm run backend
# In another terminal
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

## Phase 4 journey search

On a configured development Supabase project, apply migrations and seed the corridor and simulated timetable. A fresh `supabase start` loads the seed files from `supabase/config.toml`. On an existing local database, run `supabase migration up --local`, then apply the updated corridor and search seeds in that order. No production train or fare feed is used.

```sh
docker exec -i supabase_db_mahsr-connect psql -U postgres -d postgres -v ON_ERROR_STOP=1 < supabase/seeds/corridor.sql
docker exec -i supabase_db_mahsr-connect psql -U postgres -d postgres -v ON_ERROR_STOP=1 < supabase/seeds/search_timetable.sql
docker exec -i supabase_db_mahsr-connect psql -U postgres -d postgres -v ON_ERROR_STOP=1 < supabase/tests/phase4.sql
```

For the configured browser tests, provide the local Supabase URL and public key, set `VITE_ENABLE_PHONE_OTP=true` and run `MAHSR_SEARCH_E2E=1 npm run test:e2e -- tests/phase4.spec.ts`. The mobile test intercepts OTP requests and uses a synthetic code. The planner test uses the real seeded Data API. Real SMS delivery requires a configured sender. Search, fares and any later payment flow use simulated data and no live gateway.

## Phase 5 booking

Search a simulated journey, choose a train, select one seat per passenger, and review the fare. Enter sample passenger names and choose **Simulate payment and book**. Confirm the reference in **Booking history**. A cancellation releases the seats for this demo journey. The checkout does not collect payment credentials or charge money.

The configured flow requires the Phase 5 migration, the search seed and an authenticated account. To run the API race and checkout tests, provide the local Supabase URL and publishable key along with access tokens for two distinct disposable test passengers as `MAHSR_BOOKING_TEST_FIRST_TOKEN` and `MAHSR_BOOKING_TEST_SECOND_TOKEN`. Run `npm run test:e2e -- tests/booking.spec.ts` against the disposable database. The tests use local test sessions, exercise the real Data API, and cancel the reservations they create. Keep test access tokens out of version control.

## Phase 6 tickets and map

Complete checkout, then choose **View digital ticket**. Select a passenger ticket when a booking has multiple seats. Use **Download ticket** for a standalone HTML copy, **Print ticket** to print or save as PDF, or **Verify ticket** to check validity. Cancellation makes the ticket fail verification. A sample QR verifies only in the original demo browser tab. A configured Supabase environment can verify a ticket from another device that can reach the app.

In **My journey**, view upcoming or recent bookings, departure and arrival times, platform details and links to tickets. The **Corridor map** shows the twelve stations as a schematic. The shared **Back** button follows the app history or falls back to a relevant page on direct visits.

To verify against the database, apply the Phase 6 migration and run `npm run test:e2e -- tests/booking.spec.ts` with the test configuration above. The default frontend suite tests booking through QR download and verification, cancellation, corridor map interaction and Back navigation.

## Phase 7 station navigation and boarding

Open **Station guide** and select a station, a starting point and a destination. Click map markers to change the destination or use the selectors. Enable **Step-free route** to route via the lift. The route summary shows walking directions, distance and an estimated duration.

From a confirmed booking in **My journey** or **Booking history**, open **Boarding assistance** to see the assigned platform, gate, coach position, seat, scheduled countdown and ticket shortcut. The demonstration uses a boarding window that opens 20 minutes before scheduled departure. Manual demo boarding records the confirmation independently of this countdown. Phase 8 displays simulated operational changes and alerts alongside these scheduled details.

Apply the Phase 7 migration for authenticated demo boarding. Verify route calculations and the sample workflow with `npm run test:e2e -- tests/station.spec.ts`. For database authorization and idempotency checks, run `supabase/tests/phase7.sql` against a seeded local test database with `psql -v ON_ERROR_STOP=1`.


## Phase 8 Python API, tracking and alerts

The React frontend calls `/api` on the Python application service. Vite proxies it to `http://127.0.0.1:8009` during development. Use `MAHSR_BACKEND_PORT` for a different Python port and `MAHSR_BACKEND_URL` for the Vite proxy target. Serve the production frontend and API behind the same origin when configuring hosting.

Sample mode needs no database credentials. Open **Track train** to follow the accelerated demonstration. The route follows approximate station coordinates and OpenStreetMap tiles require a network connection. The map, schedule and progress are simulated.

For authenticated mode, apply the Phase 8 migration and configure the existing frontend Supabase variables. In the Python process also set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. Supabase Auth continues to issue passenger sessions. Python forwards the caller's token for protected application operations, and PostgreSQL retains row-level policies and booking transactions. The backend uses the Python standard library.

Set `SUPABASE_SERVICE_ROLE_KEY` only on the Python server to enable the notification worker. It checks simulated services with confirmed reservations every 30 seconds. It publishes only events relevant to each booking. Owners can see and mark read their alerts. If Supabase Realtime is enabled for the notifications table, changes trigger immediate refreshes. Periodic polling covers reconnects and local stacks without Realtime.

Verification commands:

```sh
python3 -m unittest backend.test_simulation backend.test_assistant
MAHSR_TRACKING_E2E=1 npm run test:e2e -- tests/tracking.spec.ts
docker exec -i supabase_db_mahsr-connect psql -U postgres -d postgres -v ON_ERROR_STOP=1 < supabase/tests/phase8.sql
```

Run the existing configured booking and search tests with the Python API connected to the same disposable Supabase stack. The notification SQL test rolls back its synthetic records.

## Assistant, voice and PWA

The language menu offers English, Hindi, Marathi and Gujarati for the assistant and shared controls. Open **Travel assistant** for suggested questions about a booking. Voice input is available in supporting browsers with microphone permission. Station routes, boarding instructions and assistant answers can also be read aloud where device speech synthesis is available.

For optional Gemini help, set `GEMINI_API_KEY` and `GEMINI_MODEL` on the Python server. After signing in, opt in from the assistant. General questions can be sent to Gemini with no booking context. The local FAQ remains available if the provider is disabled or unavailable.

Production builds emit a service worker and application manifest. Install from a supported browser. The station guide and corridor map can be reopened offline after the first successful load. Account data, bookings, ticket verification and tracking require a connection.

```sh
npm run lint
npm run build
node --test scripts/test-hosting.mjs
MAHSR_PWA_E2E=1 MAHSR_E2E_PORT=4173 npm run test:e2e -- tests/assistant-pwa.spec.ts
```
