"""Production transport for the shared Python application API."""

from http import HTTPStatus
import json

from .server import ApiError, Database, Handler


class WsgiRequest:
    db = Database()
    body = Handler.body
    token = Handler.token
    route = Handler.route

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
        payload = WsgiRequest(environment).route()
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
