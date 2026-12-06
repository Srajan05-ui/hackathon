# Deploy MAHSR Connect on Cloudflare

Cloudflare Pages serves the Vite frontend and PWA. Its `MAHSR_API` service binding calls a private Python Worker for `/api/*`. Supabase handles authentication and database access.

## Prepare Supabase

Apply the SQL files in `supabase/migrations` in order and seed the demo timetable as described in [the database guide](database.md). Get the Supabase Project URL and publishable key from the dashboard. Enable phone authentication and configure the SMS provider for mobile OTP testing.

## Deploy the Python API

Install Node.js 24 and [uv](https://docs.astral.sh/uv/getting-started/installation/). Run these commands from the repository root in your terminal.

```sh
npx wrangler login
python3 scripts/cloudflare-api.py deploy
```

In **Workers & Pages → mahsr-connect-api → Settings → Variables and Secrets**, set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` for the Worker. The Worker config disables `workers.dev` and preview URLs. Pages connects to it directly through the service binding.

## Deploy the frontend

1. In **Workers & Pages**, create a **Pages** project and connect `Srajan05-ui/hackathon`. Choose `feature/solo-development` for production. Keep the root at the repository root and set the build command to `npm run build` and output directory to `dist`.
2. Set `NODE_VERSION` to `24`. Set the Pages build variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` to the Supabase Project URL and publishable key. Only add public values to `VITE_` variables.
3. In the Pages project settings, add a production **Service binding** named `MAHSR_API` and select `mahsr-connect-api`. Redeploy Pages after saving the settings. The Pages project uses the dashboard settings. The API Worker configuration is under `deploy/cloudflare`.
4. In **Supabase → Authentication → URL Configuration**, set the Site URL to the Pages URL and add that domain's exact `/login` and `/reset-password` redirect URLs.

## Verify the deployment

1. Open `https://<project>.pages.dev/api/health` and confirm HTTP 200 with `{"status":"ok"}`.
2. Open `https://<project>.pages.dev/api/stations` and confirm that it returns station data. This checks the Worker-to-Supabase connection.
3. Sign in with a test passenger and check train search, bookings, QR tickets, and tracking. The sample tracking endpoint is `/api/tracking?run=sample`.

This setup provides the on-demand API. Automatic train-alert publishing still requires a scheduled publisher or the existing continuous Python publisher. The optional Gemini provider is disabled on the Worker, so the frontend uses its railway FAQ fallback. Free plans have usage limits, and the SMS provider may bill separately.

[Cloudflare Python Workers](https://developers.cloudflare.com/workers/languages/python/) · [Cloudflare Pages service bindings](https://developers.cloudflare.com/pages/functions/bindings/#service-bindings) · [Workers limits](https://developers.cloudflare.com/workers/platform/limits/)
