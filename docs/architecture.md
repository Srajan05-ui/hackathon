# System architecture

Use one Vite SPA and a Supabase backend. Organize React code by passenger feature, with shared components, route guards, formatting and service adapters. Vercel serves the built assets. Supabase Auth supplies the session, PostgreSQL stores railway and passenger data, and Edge Functions provide server-only integrations. Public station maps are versioned static assets.

| Data flow | Source and consumers |
| --- | --- |
| Authentication | Supabase issues a session. The React provider supplies identity for route access and sends authenticated requests. PostgreSQL checks row ownership. |
| Search and booking | Planner sends station IDs, date, class and party size to search. The selected run and stop sequences scope seat inventory. Booking submits the chosen seats and passenger details. The database calculates fare, claims occupied legs and returns a confirmed reference. |
| Ticket and dashboard | Owner-scoped queries load the booking, passenger ticket and upcoming trip. QR verification resolves current validity from a token. Dashboard and boarding views use the same booking and run assignment. |
| Station navigation | Select the station layout, origin and destination. Run Dijkstra on nonnegative walking-distance edge weights. For accessible routing, exclude stairs, escalators and edges unavailable to wheelchair users before finding the route. Pair the highlighted path with textual steps. |
| Tracking and notifications | Store a simulation start time, stop timings and delay events per run. Derive position, speed and ETA from one timestamped simulation state. Tracking and boarding consume the same snapshot. Persist deduplicated run events and passenger notifications. Load current state on reconnect before applying subsequent Realtime updates. |
| Assistant and offline | FAQ answers use an authorized journey snapshot and the station graph. Optionally call Gemini with minimized context from an Edge Function. Local translations and text stay usable without browser speech support. Cache public offline guidance and the shell when PWA support is added. |

## Failure paths

Show recoverable network errors while preserving safe planner inputs. Return a seat conflict if inventory changes before confirmation and refresh the seat map. If a booking response is lost, retry with the original idempotency key. On Realtime disconnection, indicate stale journey data and refresh when connectivity returns. If a station route is unavailable, explain the reason and keep facility search available.

Phase 2 verifies the route structure using fixture adapters. Later phases replace adapter implementations while preserving the screen-facing contracts. Use [requirements](prd.md), [API contracts](api.md), [database design](database.md), [security](security.md) and the [roadmap](phase-0-audit.md) to determine each phase's acceptance checks.

Phase 3 uses two storage models. Supabase PostgreSQL holds relational and passenger records. Browser IndexedDB holds versioned public station guides and FAQ documents, with bundled JSON available if browser storage is unavailable. See [data stores](data-stores.md) for ownership and seed data.
