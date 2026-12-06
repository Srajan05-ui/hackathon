"""Shared HTTPS client for credential-bearing upstream requests."""

from urllib.request import HTTPRedirectHandler, build_opener


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


open_request = build_opener(NoRedirect()).open
