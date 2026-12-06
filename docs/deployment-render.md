# Deploy MAHSR Connect on Render and Cloudflare Pages

## Render backend

1. In Supabase, apply the migrations in `supabase/migrations/` in order and seed the simulated timetable. Copy the project URL and the publishable key.
2. In the Render dashboard, select **New → Blueprint**, connect `Srajan05-ui/hackathon`, and select `feature/solo-development`. Render reads the root `render.yaml` and creates a free Python web service.
3. Enter `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` when prompted. Once the service is live, open its HTTPS `onrender.com` URL with `/api/health` appended. Expect HTTP 200. Copy the service URL and the generated `MAHSR_ORIGIN_TOKEN` from Render's Environment settings for the next section.

The free web service can sleep when idle. The separate notification publisher requires an always-running worker and server-side Supabase credentials. This Blueprint provisions only the web service.

## Cloudflare Pages frontend

1. In Cloudflare, open **Workers & Pages → Create → Pages → Connect to Git** and select `Srajan05-ui/hackathon`. Set the production branch to `feature/solo-development`, the build command to `npm run build`, and the output directory to `dist`. Leave the root directory at the repository root.
2. Set `NODE_VERSION` to `24`. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` to the same Supabase public values used by Render.
3. In Pages **Settings → Variables and Secrets**, set `API_ORIGIN` to the Render HTTPS origin with no path. Add `API_ORIGIN_TOKEN` as a production secret with the exact value of Render's `MAHSR_ORIGIN_TOKEN`. Redeploy after saving. The Pages Function uses this secret server-side.
4. Set the Pages URL as the Site URL in Supabase Auth. Add the exact Pages URLs ending in `/login` and `/reset-password` to the redirect allowlist. Configure the Supabase phone/SMS provider before testing mobile OTP.
5. Open the `pages.dev` URL and check `/api/health`. Test sign-in, train search, and the booking flow with test data. Confirm that a direct request to an API route other than the health probe on Render returns HTTP 403 without the origin token.

[Render Blueprint reference](https://render.com/docs/blueprint-spec) · [Cloudflare Pages Git integration](https://developers.cloudflare.com/pages/configuration/git-integration/) · [Pages Functions secrets](https://developers.cloudflare.com/pages/functions/bindings/#secrets)
