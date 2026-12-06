"""MAHSR application HTTP API and optional railway-event worker.

Supabase Auth issues the passenger tokens. The API forwards the original token
to PostgreSQL's Data API, where existing row policies and transactions apply.
"""

import asyncio
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import logging
import os
from threading import Thread
import time
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlencode, urlsplit
from urllib.request import Request
from uuid import UUID

from .assistant import LANGUAGES, optional_answer
from .simulation import CORRIDOR, Run, due_events, sample_run, snapshot
from .transport import open_request as urlopen

PUBLIC_RPC = {"search_runs", "get_seat_map", "verify_ticket"}
PASSENGER_RPC = {"create_booking", "cancel_booking", "booking_history", "booking_tickets", "confirm_boarding"}
CLIENT_ERRORS = {
    "23505": "Seats are no longer available",
    "22023": "Check the submitted details",
    "P0002": "Record not found",
    "42501": "Permission denied",
}
logger = logging.getLogger("mahsr")


class ApiError(Exception):
    def __init__(self, status, message, code=None):
        self.status = status
        self.body = {"message": message, "code": code}


def uuid(value):
    try:
        return str(UUID(value))
    except (ValueError, TypeError, AttributeError):
        raise ApiError(400, "Invalid identifier") from None


class Database:
    def __init__(self, settings=None, transport=None):
        if settings is None:
            settings = os.environ
        self.origin = settings.get("SUPABASE_URL", "").rstrip("/")
        self.public_key = settings.get("SUPABASE_PUBLISHABLE_KEY", "")
        self.worker_key = settings.get("SUPABASE_SERVICE_ROLE_KEY", "")
        self.transport = transport or self.request
        if self.origin:
            origin = urlsplit(self.origin)
            if (origin.scheme != "https" and not
                    (origin.scheme == "http" and origin.hostname in {"localhost", "127.0.0.1", "::1"})):
                raise ValueError("SUPABASE_URL must use HTTPS or local HTTP")
            if not origin.hostname or origin.username or origin.password or origin.path or origin.query or origin.fragment:
                raise ValueError("SUPABASE_URL must be an origin")

    @staticmethod
    async def request(request, timeout):
        try:
            with urlopen(request, timeout=timeout) as response:
                return response.status, response.read()
        except HTTPError as error:
            with error:
                return error.code, error.read()

    async def call(self, method, path, body=None, token=None, worker=False):
        key = self.worker_key if worker else self.public_key
        if not self.origin or not key:
            raise ApiError(503, "Supabase is not configured for this Python service")
        headers = {"apikey": key, "Content-Type": "application/json", "Accept": "application/json"}
        credential = token or key
        if token or credential.count(".") == 2:
            headers["Authorization"] = "Bearer " + credential
        if method == "PATCH":
            headers["Prefer"] = "return=representation"
        data = json.dumps(body).encode() if body is not None else None
        request = Request(self.origin + "/rest/v1/" + path, data=data, headers=headers, method=method)
        try:
            status, raw = await self.transport(request, timeout=8)
            if 200 <= status < 300:
                return json.loads(raw) if raw else None
        except (URLError, TimeoutError, OSError, ValueError):
            raise ApiError(502, "The database did not respond") from None

        try:
            details = json.loads(raw)
        except ValueError:
            details = {}
        if not isinstance(details, dict):
            details = {}
        code = details.get("code")
        if not isinstance(code, str):
            code = None
        message = CLIENT_ERRORS.get(code, "Data request failed")
        if code == "22023" and details.get("message") == "Booking request already used":
            message = "Booking request already used"
        status = status if status in {400, 401, 403, 404, 409, 429} else 502
        raise ApiError(status, message, code)

    async def rpc(self, name, data, token=None, worker=False):
        return await self.call("POST", "rpc/" + name, data, token, worker)


async def load_run(db, identifier, worker=False):
    schedule = await db.rpc("tracking_schedule", {"run_id": identifier}, worker=worker)
    if not schedule:
        raise ApiError(404, "Simulated train run not found")
    run = Run.from_schedule(schedule)
    if (any(stop.code not in CORRIDOR for stop in run.stops) or
        any(not first.departure or not last.arrival or first.departure >= last.arrival
            for first, last in zip(run.stops, run.stops[1:]))):
        raise ApiError(409, "This run has an incomplete simulation schedule")
    return run


async def publish_once(db):
    run_ids = await db.rpc("simulation_targets", {}, worker=True) or []
    for identifier in run_ids:
        try:
            events = due_events(await load_run(db, identifier, worker=True), datetime.now(timezone.utc))
            if events:
                await db.rpc("publish_simulation_events", {"run_id": identifier, "events": events}, worker=True)
        except ApiError as error:
            logger.warning("Unable to publish one run: HTTP %s", error.status)


def notification_worker(db):
    while True:
        try:
            asyncio.run(publish_once(db))
        except ApiError as error:
            logger.warning("Unable to load simulation targets: HTTP %s", error.status)
        time.sleep(30)


class Handler(BaseHTTPRequestHandler):
    server_version = "MAHSR"
    db: Database

    def log_message(self, *_):
        # Verification codes, session tokens, and passenger names stay out of request logs.
        return

    def respond(self, status, payload):
        data = json.dumps(payload, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def body(self):
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 <= size <= 32768:
                raise ApiError(413, "Request is too large")
            value = json.loads(self.rfile.read(size)) if size else {}
        except (ValueError, UnicodeError):
            raise ApiError(400, "Invalid JSON") from None
        if not isinstance(value, dict):
            raise ApiError(400, "Expected a JSON object")
        return value

    def token(self, required):
        auth = self.headers.get("Authorization", "")
        token = auth.removeprefix("Bearer ") if auth.startswith("Bearer ") else ""
        if required and not token:
            raise ApiError(401, "Sign in to continue")
        return token or None

    async def route(self):
        url = urlsplit(self.path)
        query = parse_qs(url.query)
        if self.command == "GET" and url.path == "/api/health":
            return {"status": "ok"}
        if self.command == "GET" and url.path == "/api/tracking":
            now = datetime.now(timezone.utc)
            identifier = query.get("run", ["sample"])[0]
            if identifier == "sample":
                run, train_time = sample_run(now)
                data = snapshot(run, train_time, now)
                last_sequence = run.stops[-1].sequence
                data["sample_events"] = [
                    event for event in due_events(run, train_time)
                    if event["kind"] == "delay"
                    or event["kind"] in {"departure", "boarding", "platform", "gate"} and event["sequence"] == 1
                    or event["kind"] == "next_station"
                    or event["kind"] in {"approaching", "arrival"} and event["sequence"] == last_sequence
                ][-12:]
                return data
            return snapshot(await load_run(self.db, uuid(identifier)), now, now)
        if self.command == "GET" and url.path == "/api/stations":
            return await self.db.call("GET", "stations?select=code,name,region&order=corridor_order")
        if url.path == "/api/profile" and self.command in {"GET", "PATCH"}:
            token = self.token(required=True)
            body = None
            if self.command == "PATCH":
                body = self.body()
                name, locale = body.get("display_name"), body.get("locale")
                if (not isinstance(name, str) or not 1 <= len(name.strip()) <= 80
                        or locale not in ("en", "hi", "mr", "gu")):
                    raise ApiError(400, "Enter a valid display name and language")
                body = {"display_name": name.strip(), "locale": locale}
            rows = await self.db.call(self.command, "profiles?select=display_name,locale", body, token)
            if len(rows) != 1:
                raise ApiError(404, "Passenger profile unavailable")
            return rows[0]
        if self.command == "GET" and url.path == "/api/notifications":
            params = {"select": "id,booking_id,message,created_at,read_at", "order": "created_at.desc", "limit": "50"}
            if "booking" in query:
                params["booking_id"] = "eq." + uuid(query["booking"][0])
            return await self.db.call("GET", "notifications?" + urlencode(params), token=self.token(required=True))
        if self.command == "PATCH" and url.path.startswith("/api/notifications/"):
            identifier = uuid(url.path.rsplit("/", 1)[1])
            rows = await self.db.call("PATCH", "notifications?id=eq." + identifier, {
                "read_at": datetime.now(timezone.utc).isoformat(),
            }, self.token(required=True))
            if not rows:
                raise ApiError(404, "Notification not found")
            return None
        if self.command == "POST" and url.path == "/api/assistant":
            token = self.token(required=True)
            body = self.body()
            question, language = body.get("question"), body.get("language")
            if not isinstance(question, str) or not 1 <= len(question.strip()) <= 240 or not isinstance(language, str) or language not in LANGUAGES:
                raise ApiError(400, "Enter a valid railway question")
            profile = await self.db.call("GET", "profiles?select=id&limit=1", token=token)
            if not profile:
                raise ApiError(403, "Passenger profile unavailable")
            return {"answer": self.answer(question.strip(), language)}
        if self.command == "POST" and url.path.startswith("/api/rpc/"):
            name = url.path.removeprefix("/api/rpc/")
            if name in PUBLIC_RPC:
                return await self.db.rpc(name, self.body())
            if name in PASSENGER_RPC:
                token = self.token(required=True)
                return await self.db.rpc(name, self.body(), token=token)
        raise ApiError(404, "Unknown endpoint")

    answer = staticmethod(optional_answer)

    def dispatch(self):
        try:
            self.respond(200, asyncio.run(self.route()))
        except ApiError as error:
            self.respond(error.status, error.body)
        except (BrokenPipeError, ConnectionResetError):
            pass

    do_GET = dispatch
    do_POST = dispatch
    do_PATCH = dispatch


def main():
    logging.basicConfig(level=logging.INFO)
    Handler.db = Database()
    port = int(os.getenv("MAHSR_BACKEND_PORT", "8009"))
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    if Handler.db.origin and Handler.db.worker_key:
        Thread(target=notification_worker, args=(Handler.db,), daemon=True).start()
    logger.info("Python application API listening on port %s", port)
    server.serve_forever()


if __name__ == "__main__":
    main()
