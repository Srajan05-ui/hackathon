# Data stores and fixture sources

| Store | Data | Reason |
| --- | --- | --- |
| Supabase PostgreSQL | Stations, trains, scheduled runs and stops, coach layouts, seats, profiles, bookings, opaque ticket identifiers, occupancy, railway events and notifications | Constraints and transactions protect relationships. Row Level Security keeps passenger data owner-scoped. |
| Browser IndexedDB | Versioned public station guides and FAQ documents | Guides have nested layouts and facilities. FAQ documents can vary by locale. Both can be read locally without a second hosted database or a database request. |
| Supabase Auth | Identity, email verification, password reset, and sessions | The application receives a session and profile identifier from Auth. It never manages password hashes directly. |

The `mahsr-public-documents` database is initialized from JSON under `src/data/`. Existing documents are reused while their content versions match. Increment the document version when editing a bundled collection. Browsers that restrict IndexedDB use the bundled JSON. No passenger, booking, session or operational data is written to this document database. As of Phase 3, loading a fresh app shell still requires a connection. Full offline installation is planned for Phase 10.

## Seed purposes

- `supabase/seeds/corridor.sql` contains a subset of publicly named corridor stations. Its codes and ordering numbers are application identifiers. Phase 4 will verify the full dataset before connecting train search to PostgreSQL.
- `supabase/seeds/simulated_operations.sql` contains a dated demo train run, times, platforms, coaches and seats. These are synthetic, fixed fixtures for testing relationships.
- `supabase/tests/phase3.sql` creates synthetic users and bookings inside a rolled-back transaction for RLS tests. The browser authentication test uses disposable addresses under `example.test` and Mailpit. No passenger data is part of the operational seeds.

PostgreSQL supplies the authoritative station and train IDs when Phase 4 connects the search. Documents may refer to stations by code. Keep inventory and passenger identity in PostgreSQL and Auth. Railway event payloads can use PostgreSQL JSONB when they require variable fields alongside run IDs.

See [database design](database.md) and [auth setup](auth.md).

Phase 4 expands the corridor seed to all 12 planned stations. Station codes are application identifiers. The separate `supabase/seeds/search_timetable.sql` fixture creates a 90-day demonstration timetable in both directions. Service numbers, times, seat counts and fare calculations are simulated. [NHSRCL corridor FAQ](https://nhsrcl.in/en/faqs)

The public document store ships a separate simulated station layout for each corridor stop. Mumbai BKC displays its underground concourse and platform levels. The other stations display elevated platforms. Each route graph lists demo facility positions, walking distances, stairs, escalators and lifts. Dijkstra’s algorithm picks the shortest path with the chosen filters. Step-free routes exclude stairs and escalators. Walking time uses demonstration pace assumptions of 80 m/min for the default setting and 55 m/min for step-free routes. The layout is illustrative and does not represent the actual interiors of corridor stations.
