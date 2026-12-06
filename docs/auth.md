# Authentication and passenger access

Supabase Auth issues and refreshes passenger sessions. A single React auth provider exposes loading, signed-out and signed-in states. Protected routes wait for session initialization, then send signed-out users to sign-in with a validated internal return path. The database and server enforce authorization independently of the route guard.

| Flow | Planned behavior |
| --- | --- |
| Register | Accept email, password and display name. Follow the configured email confirmation flow. Initialize the profile through a database trigger keyed by the Auth user ID. |
| Sign in | Use email and password. Show a generic failure message. Restore the requested internal page once the session is established. |
| Recover password | Send a reset link with an allowlisted callback. On the recovery event, show the new password form. Display the same reset acknowledgement for known and unknown addresses. |
| Session | Use the Supabase client for persistence and refresh. Subscribe once to auth changes. Clear the subscription on teardown and clear private state on sign-out. |
| Profile | Allow passengers to read and update approved profile fields under their own user ID. |
| Optional Google | Add OAuth after credentials and redirect URLs are configured. The same profile and RLS model applies. |

Anonymous users can read approved public station and schedule data. Authenticated passengers can read their own profiles, bookings, tickets and notifications. Booking and cancellation writes go through server-side operations. The service role is restricted to trusted runtime tasks such as publishing simulation events.

Test confirmation, recovery, sign-out, refresh, expired sessions, return paths and isolation with two user accounts.

See [database](database.md) and [security](security.md).

## Phase 3 implementation and local verification

Configure the app with the two public variables in `.env.example`. Without them, the UI retains its labeled sample mode. With a valid URL and publishable key, the app uses Supabase Auth and requires sessions on the dashboard, profile, booking and ticket routes. Booking and ticket screens still demonstrate mock interfaces. The signed-in dashboard links to account details and journey planning.

Install the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) and start Docker, then run:

```sh
supabase start
cp .env.example .env.local
supabase status
```

Put the local publishable key or legacy anon key in `.env.local` and restart Vite. Use the local address `http://127.0.0.1:3000` for both signup and reset. At `http://127.0.0.1:54324`, Mailpit captures confirmation and recovery messages. Open the links in the same browser that requested them so PKCE has the verifier. For any future hosted project, configure exact HTTPS callback URLs ending in `/login` and `/reset-password`. The browser build accepts only an HTTPS Supabase origin or loopback HTTP for development.

Run the browser auth test against this local stack:

```sh
MAHSR_AUTH_E2E=1 npm run test:e2e -- tests/auth.spec.ts
docker exec -i supabase_db_mahsr-connect psql -U postgres -d postgres -v ON_ERROR_STOP=1 < supabase/tests/phase3.sql
```

The SQL fixture test rolls back its inserts. Run the regular frontend suite with a Vite process that has no Supabase configuration. In Codex Cloud, set `CHROMIUM_PATH=/usr/bin/chromium` for the installed system browser.

Phase 3 verification used PostgreSQL 17, Supabase Auth, PostgREST and Mailpit in a disposable local stack. It covered signup, confirmation, profile persistence, logout, password recovery, and return to the protected page after login. The SQL test verified anonymous reference reads, profile updates by the owner, and isolation of profiles, bookings, ticket details and notifications across two passengers. The managed cloud environment ran out of disk space when unpacking the full Supabase PostgreSQL Docker image. Verification used a smaller PostgreSQL container with the Auth and Data API components. No hosted project was configured.

## Optional mobile number and SMS verification

Phase 4 adds passwordless mobile registration and sign-in. In a dedicated Supabase project, enable the Phone provider and configure a supported SMS sender under Supabase Auth. Set your Auth SMS expiry and resend and verification limits, using six-digit codes to match this form. Check provider pricing and applicable SMS requirements before enabling delivery. After provider setup, set `VITE_ENABLE_PHONE_OTP=true` in `.env.local` and restart Vite. The browser settings still require only the Supabase origin and publishable key. Keep the SMS credentials in Supabase Auth.

The app submits the number in international format. The registration form allows account creation. The sign-in form requests a code for an existing account. Each challenge is sent to the supplied number, and Supabase Auth verifies it, checks expiry and establishes the session. The input masks the code and clears it on submission. The application does not persist raw codes in its PostgreSQL tables, IndexedDB, browser storage or logs. Supabase retains the short-lived verification state it needs to validate the challenge. A mobile-only account signs in again by requesting a fresh code.

Email password recovery sends a reset link. It lets the user choose a new password, and the old password is never retrieved or displayed. Opening the link in the requesting browser completes the PKCE verification. [Supabase phone login documentation](https://supabase.com/docs/guides/auth/phone-login)
