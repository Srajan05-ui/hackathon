"""Private Cloudflare Worker entry point for the MAHSR Python API."""

import asyncio
from io import BytesIO
import json
from urllib.parse import urlsplit

from workers import Response, WorkerEntrypoint, fetch

from backend.server import ApiError, Database, Handler

BODY_LIMIT = 32_768
RESPONSE_HEADERS = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
}


async def cloudflare_request(request, timeout):
    options = {
        "method": request.get_method(),
        "headers": dict(request.header_items()),
        "redirect": "manual",
    }
    if request.data is not None:
        options["body"] = request.data.decode()
    async with asyncio.timeout(timeout):
        response = await fetch(request.full_url, **options)
        return response.status, await response.bytes()


class ApiRequest:
    body = Handler.body
    token = Handler.token
    route = Handler.route

    def __init__(self, request, body, db):
        self.db = db
        self.command = request.method
        url = urlsplit(request.url)
        self.path = url.path + ("?" + url.query if url.query else "")
        self.headers = {
            "Authorization": request.headers.get("Authorization") or "",
            "Content-Length": str(len(body)),
        }
        self.rfile = BytesIO(body)

    def answer(self, question, language):
        # Keep the interactive FAQ fallback in the frontend on this deployment.
        return None


class Default(WorkerEntrypoint):
    async def fetch(self, request):
        try:
            if request.method not in {"GET", "POST", "PATCH"}:
                raise ApiError(405, "Unsupported API method")
            body = b"" if request.method == "GET" else await request.bytes()
            if len(body) > BODY_LIMIT:
                raise ApiError(413, "Request is too large")
            settings = {
                name: getattr(self.env, name, "") or ""
                for name in ("SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY")
            }
            try:
                db = Database(settings, transport=cloudflare_request)
            except ValueError:
                raise ApiError(503, "Invalid Supabase configuration") from None
            payload = await ApiRequest(request, body, db).route()
            status = 200
        except ApiError as error:
            status, payload = error.status, error.body
        return Response(json.dumps(payload, ensure_ascii=False), status=status, headers=RESPONSE_HEADERS)
