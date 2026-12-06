# PostgreSQL design

Supabase Auth owns identities. PostgreSQL owns railway fixtures and passenger records. Store timetable instants as `timestamptz`, derive passenger travel dates in Asia/Kolkata, and represent money as whole paise. Railway seed data carries simulation metadata.

| Table | Keys, relationships and constraints |
| --- | --- |
| `profiles` | User UUID primary key and FK to `auth.users`. Display name, locale and timestamps. Check locale against en, hi, mr and gu. |
| `stations`, `trains` | UUID primary keys and unique station codes and train numbers. Stations store coordinates for tracking. |
| `train_runs` | UUID primary key and train FK. Service date, run status and simulation clock parameters. |
| `run_stops` | Composite primary key `(run_id, stop_sequence)`, station FK, scheduled arrival and departure. Unique station per corridor run. Store platform and gate assignment here. |
| `coaches`, `seats` | Coach FK to train, seat FK to coach. Unique coach code per train and unique seat label per coach. Store travel class, layout position and seat type. |
| `bookings` | UUID primary key, owner FK, run FK and composite FKs to the start and end run stops. Check start sequence is below end. Unique public reference and unique `(owner_id, idempotency_key)`. Keep status and total paise. |
| `booking_passengers` | UUID primary key, booking FK, seat FK, passenger display name and fare in paise. One passenger and seat assignment per row. |
| `seat_occupancy` | Primary key `(run_id, seat_id, leg_sequence)` with FKs to the run leg, seat and booking passenger. Each row claims the leg beginning at that sequence. |
| `tickets` | UUID primary key, unique booking passenger FK and unique verification token. Ticket validity derives from booking status. |
| `railway_events` | UUID primary key, run FK, event type, effective time and event payload. A unique source event key deduplicates simulator writes. |
| `notifications` | UUID primary key, recipient FK and optional booking and event FKs. Store event key, created time and read time. Unique `(recipient_id, event_key)` prevents duplicate notifications. |

## Booking and cancellation

A passenger booking RPC derives the owner from the session and validates the ordered stops, fare, class, seats and passenger count. Within one transaction it writes the booking, passengers and occupancy rows for each leg from boarding to the stop before alighting. A uniqueness conflict aborts the transaction and maps to a seat conflict response. A seat can be resold for a non-overlapping part of the same run. A repeated idempotency key returns the original result for the same payload and rejects a different payload. Cancellation locks the booking, validates eligibility, changes status and removes occupancy in one transaction. Ticket verification reads the resulting status.

## RLS, indexes and migration order

Grant passengers reads of their own rows using `auth.uid()`. Authorize dependent passenger and ticket rows through their booking owner. Allow profile updates and notification read-state changes through column grants or narrowly scoped functions. Keep occupancy and internal data behind server-side projections and grant write access only to trusted functions or services. Public reads cover approved reference and timetable data.

Index `run_stops(station_id, departure_at)` for search, `bookings(owner_id, created_at)` for history, `railway_events(run_id, effective_at)` for tracking, and `notifications(recipient_id, created_at)` for inbox queries. Index foreign keys used in ownership checks and availability joins where existing keys do not cover them.

In Phase 3, add ordered SQL migrations under `supabase/migrations/` for reference tables, passenger and journey tables, grants and RLS. Use later migrations for booking RPC, verification and Realtime publication. Put deterministic fixtures in `supabase/seed.sql`. Verify a fresh local reset and upgrade from the prior migration state before applying changes remotely.

See [API contracts](api.md) and [security](security.md).

## Phase 3 implementation

The initial migration creates the railway, passenger and booking schema, explicit Data API grants, indexes and RLS. Auth initializes profiles through a restricted trigger outside the API schema. Passengers can change display name, locale and their own notification read timestamp. The service role holds write access for later server operations. The schema includes the unique occupancy key for overlapping legs. Booking RPC, QR verification and Realtime publication remain scheduled for their implementation phases.

Local Supabase loads the two SQL fixtures listed in `supabase/config.toml`. See [data stores and fixture sources](data-stores.md) for the boundary between the relational database, browser document store and test fixtures.

Phase 5 implements transactional booking and cancellation. The booking stores a request fingerprint for replay validation. The function serializes matching user and idempotency keys, validates the requested route and seat class, and inserts allocations in a consistent order. The occupancy primary key arbitrates simultaneous claims for overlapping legs. Any failed allocation rolls back the whole booking. History uses row-level security, and cancellation keeps a record of the booking while releasing its allocations.

Phase 6 creates one ticket per booking passenger in the booking transaction and backfills tickets for earlier bookings. A uniqueness constraint prevents duplicate tickets, and a random UUID is used for public verification. Owners read ticket details through RLS. The verifier returns only whether the token resolves to a confirmed booking with a current or future service date. Ticket rows remain available to the owner after cancellation for booking history.

Phase 7 adds an owner-controlled `boarded_at` value to bookings. The application records it through an authenticated RPC, and direct passenger mutation remains restricted. Simulated platform and gate assignments come from the origin stop. The demo populates gates only for known seeded services. Other services display unassigned details when those fields are absent.
