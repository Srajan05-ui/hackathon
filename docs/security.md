# Security and passenger privacy

Apply least privilege at the database boundary. Enable RLS on passenger-facing tables. Derive identity from the validated session and apply ownership checks to bookings, tickets and notifications. Protect privileged functions with narrow grants, schema-qualified names and a fixed search path. Separate browser publishable credentials from server-only secrets and keep real environment files out of Git. Treat every `VITE_` variable as public.

Validate all input at the server, including station ordering, fare, party size, coach and seat membership. Create bookings and ticket identifiers atomically, with database-enforced seat occupancy and scoped idempotency. Store amounts as integer paise. The payment simulator records a demo outcome and accepts no card, bank or wallet credentials.

Treat the QR identifier as a secret bearer token. Generate it with cryptographic randomness, avoid logging it, serve verification over HTTPS and return minimal validity and journey information. Rate-limit public verification and disable caching of responses. Restrict the printable passenger ticket to the booking owner.

Check and allowlist auth callbacks. Avoid logging passwords, identity tokens, QR tokens or passenger names. Restrict CORS on private Edge Functions, validate payloads and rate-limit sensitive requests. Keep assistant prompts scoped to the current passenger's authorized journey. Optional Gemini receives a minimal allowlisted context without passenger identifiers or ticket tokens. FAQ answers remain available if the AI provider fails. Exclude private API responses, tickets, sessions and bookings from PWA caches.

Verify cross-account isolation with a two-passenger test, concurrent booking, canceled ticket verification, authorization of every private operation and absence of server credentials from client bundles.

See [authentication](auth.md), [database](database.md) and [API](api.md).

Phase 3 keeps the browser document database limited to public station guides and FAQ templates. The Supabase client accepts a publishable or legacy anon key. Its profile trigger runs only on Auth inserts and uses signup metadata solely to initialize the display name. See [data stores](data-stores.md).

Phase 9 sends only an opted-in general question and its selected language to the optional Gemini endpoint. The application resolves booking-specific questions locally from owner-scoped data. Phase 10 keeps private API responses out of the service worker cache. The Cloudflare forwarding function sends only the defined request headers and limits body size. The Python upstream client rejects redirects to avoid forwarding credentials to another host.
