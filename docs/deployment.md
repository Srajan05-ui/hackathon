# Deployment on Oracle Cloud and Cloudflare

For Cloudflare-only hosting, see the [Cloudflare Pages and Python Workers guide](deployment-cloudflare.md).

For Render hosting, see the [Render and Cloudflare Pages deployment guide](deployment-render.md).

Cloudflare Pages hosts the Vite frontend and PWA. An Oracle Cloud Infrastructure Compute instance runs the Python API under Gunicorn and runs the notification publisher as a separate systemd service. Cloudflare Tunnel exposes the API hostname without opening the VM's Python port to the public internet. A Pages Function forwards same-origin `/api/*` requests to that protected hostname. Supabase Auth and PostgreSQL provide account and application data.

## Oracle Compute

1. In your OCI tenancy, select a Linux Compute instance that fits your quota. The service examples assume Python 3.10 or newer, a `mahsr` system user, and a checkout at `/opt/mahsr-connect`.
2. On that VM, create the runtime environment and install the pinned production server.

   ```sh
   cd /opt/mahsr-connect
   python3 -m venv .venv
   .venv/bin/pip install -r deploy/oracle/requirements.txt
   ```

3. Copy `deploy/oracle/backend.env.example` to `/etc/mahsr-connect/backend.env` with owner-readable permissions. Set the Supabase URL and publishable key. **Enable Gemini only if wanted**, by setting a model ID and API key on the server. Apply the Supabase migrations and seed the simulated timetable in the dedicated database first.
4. For authenticated notifications, copy `deploy/oracle/worker.env.example` to `/etc/mahsr-connect/worker.env` with owner-readable permissions and configure a server-side Supabase secret key. Install the provided systemd units and start the API. Start the worker only when its credentials are configured.

   ```sh
   sudo install -m 0644 deploy/oracle/mahsr-api.service deploy/oracle/mahsr-worker.service /etc/systemd/system/
   sudo systemctl daemon-reload
   sudo systemctl enable --now mahsr-api
   curl --fail http://127.0.0.1:8009/api/health
   sudo systemctl enable --now mahsr-worker
   ```

[Oracle Always Free resources and limitations](https://www.oracle.com/cloud/free/)

## Cloudflare Pages and Tunnel

1. In **Zero Trust**, create a Cloudflare Tunnel, install its connector on the OCI VM, and route an API hostname in your Cloudflare-managed domain to `http://127.0.0.1:8009`. A locally managed tunnel can use `deploy/oracle/cloudflared.example.yml` as a template. Keep tunnel credentials on the VM.
2. Protect the API hostname with a Cloudflare Access **Service Auth** policy, and create a service token for Pages. Add its client ID and secret as server-only Pages environment variables `CF_ACCESS_CLIENT_ID` and `CF_ACCESS_CLIENT_SECRET`. Set `API_ORIGIN` to the HTTPS API hostname. Limit the token's policy to the API hostname.
3. Connect the GitHub repository to **Workers & Pages → Pages**, select `feature/solo-development`, and set the build command to `npm run build`, output directory to `dist`, and `NODE_VERSION` to `24`. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` at build time for authenticated mode. Use the public key in the browser and keep all other credentials out of `VITE_` variables.
4. Verify that the displayed hostname and intended audience are correct before publishing. For a restricted test, protect the frontend hostname with a separate Cloudflare Access policy. List the frontend origin and exact `/login` and `/reset-password` paths in Supabase Auth redirect settings. The Pages project must retain `functions/api/[[path]].js` so `/api/*` routes are forwarded and uncached.

- [Cloudflare Pages Functions routing](https://developers.cloudflare.com/pages/functions/routing/)
- [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/)
- [Cloudflare Access service tokens](https://developers.cloudflare.com/cloudflare-one/access-controls/service-credentials/service-tokens/)

## Verify the deployed application

Check `/api/health` from the frontend origin, confirm that the raw API hostname requires its service token, and complete registration, search, booking, QR verification, boarding, and tracking in the deployed browser. Verify Realtime delivery with two test passengers and confirm each sees only their own alerts. Install the PWA from a supported browser and test station navigation offline. Confirm that offline ticket and account navigation show the offline page. Check the optional Gemini and voice flows only when the intended provider and browser permissions are configured.
