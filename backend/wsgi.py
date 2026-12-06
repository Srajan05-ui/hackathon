"""Production transport for the shared Python application API."""

import asyncio
from hmac import compare_digest
from http import HTTPStatus
import json
import os

from .server import ApiError, Database, Handler


class WsgiRequest:
    db = Database()
    body = Handler.body
    token = Handler.token
    route = Handler.route
    answer = staticmethod(Handler.answer)

    def __init__(self, environment):
        self.command = environment["REQUEST_METHOD"]
        self.path = environment["PATH_INFO"]
        query = environment.get("QUERY_STRING")
        if query:
            self.path += "?" + query
        self.headers = {
            "Authorization": environment.get("HTTP_AUTHORIZATION", ""),
            "Content-Length": environment.get("CONTENT_LENGTH") or "0",
        }
        self.rfile = environment["wsgi.input"]


def application(environment, start_response):
    try:
        health_probe = environment["REQUEST_METHOD"] == "GET" and environment["PATH_INFO"] == "/api/health"
        if (os.getenv("RENDER") or os.getenv("MAHSR_ORIGIN_TOKEN")) and not health_probe:
            expected = os.getenv("MAHSR_ORIGIN_TOKEN", "").encode()
            supplied = environment.get("HTTP_X_MAHSR_ORIGIN_TOKEN", "").encode()
            if not expected or not compare_digest(expected, supplied):
                raise ApiError(403, "Origin authorization required")
        payload = asyncio.run(WsgiRequest(environment).route())
        status = 200
    except ApiError as error:
        status, payload = error.status, error.body
    result = json.dumps(payload, ensure_ascii=False).encode()
    start_response(f"{status} {HTTPStatus(status).phrase}", [
        ("Content-Type", "application/json; charset=utf-8"),
        ("Cache-Control", "no-store"),
        ("X-Content-Type-Options", "nosniff"),
        ("Content-Length", str(len(result))),
    ])
    return [result]
