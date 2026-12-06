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
