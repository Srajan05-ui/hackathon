# API contracts

These are planned contracts. Reads use Supabase queries or RPC. Transactional operations use PostgreSQL RPC. HTTP-only server features use Supabase Edge Functions. The frontend calls these through shared service modules, which can use fixture adapters in Phase 2.

| Operation | Access | Request and success result |
| --- | --- | --- |
| Auth sign-up, sign-in, recovery, sign-out | Supabase Auth | Use the Supabase SDK. Registration uses email, password and display name. Session state follows SDK auth events. |
| Stations and schedules | Public reference data | Approved projections supply station IDs, names and coordinates. |
| `search_runs` RPC | Public | Source and destination station IDs, Asia/Kolkata travel date, class, party size, sort and filters. Return run ID, stop sequences, train name and number, stops, times, duration, available seats and estimated fare in paise. |
| `get_seat_map` RPC | Passenger | Run and stop sequences plus class. Return coach and seat IDs, coordinates, types and availability by journey segment. |
| `create_booking` RPC | Passenger | Run ID, stop sequences, class, seat IDs paired with passenger names, and idempotency key. Return booking ID, reference, status, total paise and ticket summaries when ticketing is enabled. |
| `cancel_booking` RPC | Owner | Booking ID. Return current status and release reserved legs when cancellation is eligible. |
| Booking, profile, ticket and notification queries | Owner | Read approved fields via RLS. Filter bookings by status and date. Use a scoped update to mark a notification read. |
| `POST /functions/v1/verify-ticket` | Public, rate-limited | JSON body with opaque token. Return validity and safe journey fields for valid tickets. Set no-store cache headers. |
| `get_run_status` RPC and Realtime | Approved run data | Run ID returns timestamped position, speed, stop sequence, ETA, delay and status. Passenger-specific events arrive under recipient access rules. |
| `GET /station-maps/{stationId}.json` | Public static asset | Versioned SVG metadata and graph with node labels, weighted edges and accessibility flags. |
| `POST /functions/v1/travel-assistant` | Passenger when enhanced | Question, locale and optional owned booking ID. Return answer and source. The local FAQ adapter handles supported questions without this endpoint. |

Example booking request shape:

```json
{
  "runId": "5332c591-0840-4110-82ec-3554091abc87",
  "fromSequence": 1,
  "toSequence": 4,
  "travelClass": "standard",
  "passengers": [{"seatId": "157aff69-023b-4645-9bc7-01271ce1add5", "name": "Demo Rider"}],
  "idempotencyKey": "4cbe234a-18f3-4952-906e-d2072d6db73f"
}
```

Use camelCase in frontend service results and map database naming in adapters. Normalize SDK errors to stable codes, such as `INVALID_INPUT`, `UNAUTHENTICATED`, `NOT_FOUND`, `SEAT_UNAVAILABLE`, `RATE_LIMITED` and `SERVICE_UNAVAILABLE`. Edge HTTP responses use 400, 401, 404, 409, 429 or 503 as applicable and an error object with code and message. Keep database internals out of user-facing messages. Refresh availability on seat conflicts and reuse the idempotency key when retrying a booking after a network interruption.

Mock adapters return the same service result shapes. The simulator supplies schedules, fares, payments and railway events. External integrations are Supabase, OpenStreetMap tiles and optional Gemini.

See [database](database.md) and [architecture](architecture.md).

## Phase 4 train search

`search_runs(from_code, to_code, travel_date, travel_class, party_size)` reads the seeded simulated timetable from PostgreSQL. Dates use Asia/Kolkata and must be within 90 days. It returns only trains serving the requested stops in order and with enough available seats in the requested class. Results include run ID, train number and name, departure and arrival timestamps, journey duration, intermediate station names, estimated fare in paise and a seat count. The public API exposes this aggregate without revealing individual reservations. The UI sorts by departure, duration or fare and filters by time of day. Applying the search seed again extends the demo calendar.

## Phase 5 booking endpoints

| RPC | Access | Result |
| --- | --- | --- |
| `get_seat_map(run_id, from_code, to_code, travel_class)` | Public reference data | Simulated run and segment times, server-calculated fare in paise, and seat IDs, coach codes, coordinates, types and availability. |
| `create_booking(run_id, from_code, to_code, travel_class, passengers, idempotency_key)` | Signed-in passenger | One to six objects with `seat_id` and `name`. Creates one simulated booking and returns its ID, reference, total and status. |
| `booking_history()` | Signed-in passenger | The caller's reservations, including journey, seats, total and status. |
| `cancel_booking(booking_id)` | Booking owner | Marks a Phase 5 simulated booking cancelled and releases its seat legs. |

The booking RPC computes the fare and the seat legs on the server. An identical retry with the same key returns the existing receipt. A reused key with altered details returns a validation error. A conflicting seat claim returns HTTP 409 and rolls back the booking and its passenger and inventory records. Cancellation is idempotent and remains in history.

## Phase 6 digital tickets

- `booking_tickets(requested_booking)` returns one ticket per passenger for an owned booking. When the booking ID is omitted, it returns the caller's latest booking. The response includes the passenger name, route, date, times, platform, coach, seat, booking status and opaque verification token.
- `verify_ticket(token)` is a public POST RPC. It returns only a boolean. A malformed or unknown token, a cancelled booking or a past journey returns false. The token is carried in the QR link's browser fragment and submitted in the verification request body.
- `booking_history()` also returns the train number, endpoint times and platform for the dashboard. A missing platform is shown as unassigned.

## Phase 7 boarding assistance

- `booking_history()` adds the origin station code, boarding gate and `boarded_at` timestamp for the caller’s bookings.
- `confirm_boarding(booking_id)` records manual demo boarding for the authenticated owner of a confirmed, current or future simulated booking. An identical retry returns the original timestamp. The server rejects attempts against another passenger’s booking, a cancelled booking or a past journey.
- `cancel_booking(booking_id)` rejects a booking after boarding confirmation. Boarding and cancellation serialize on the booking row.

The station-routing graph is public IndexedDB content. It includes no bookings or passenger information. Guide links use public station and platform identifiers and a coach code to select a position on the schematic.

## Phase 8 Python application API

- `GET /api/tracking?run=sample|<run UUID>` returns position, delay, speed, progress, ordered stops and operating estimates. Sample mode runs on an accelerated clock.
- `GET /api/stations`, `GET /api/profile` and `PATCH /api/profile` expose predefined data operations. Profile requests require the passenger’s access token.
- `POST /api/rpc/<operation>` forwards only the known search, booking, ticket and boarding RPCs. The request cannot choose an arbitrary table or database function.
- `GET /api/notifications` supports an optional booking filter. `PATCH /api/notifications/<id>` marks an owned alert read. Both require a passenger access token.
- The service-role worker calls `simulation_targets()` and `publish_simulation_events(run_id, events)` internally. The browser API does not expose them.
