from io import BytesIO
import json
import os
import unittest
from unittest.mock import patch

from .assistant import optional_answer, requests
from .wsgi import application


class AssistantTests(unittest.TestCase):
    def test_no_provider_key_falls_back(self):
        with patch.dict(os.environ, {"GEMINI_API_KEY": "", "GEMINI_MODEL": ""}):
            self.assertIsNone(optional_answer("What should I bring?", "en"))

    def test_general_provider_question_only(self):
        requests.clear()
        payload = {"candidates": [{"content": {"parts": [{"text": "Bring your ticket."}]}}]}
        with patch.dict(os.environ, {"GEMINI_API_KEY": "synthetic", "GEMINI_MODEL": "gemini-test"}):
            with patch("backend.assistant.urlopen", return_value=BytesIO(json.dumps(payload).encode())) as request:
                self.assertEqual(optional_answer("What should I bring?", "mr"), "Bring your ticket.")
                upstream = request.call_args.args[0]
        self.assertNotIn("synthetic", upstream.full_url)
        self.assertEqual(upstream.get_header("X-goog-api-key"), "synthetic")
        body = json.loads(upstream.data)
        self.assertEqual(body["contents"][0]["parts"], [{"text": "What should I bring?"}])
        self.assertIn("Marathi", body["systemInstruction"]["parts"][0]["text"])

    def test_wsgi_preserves_auth_boundary_and_no_cache(self):
        statuses = []
        environment = {"REQUEST_METHOD": "POST", "PATH_INFO": "/api/assistant", "wsgi.input": BytesIO()}
        payload = application(environment, lambda status, headers: statuses.append((status, dict(headers))))
        self.assertEqual(statuses[0][0], "401 Unauthorized")
        self.assertEqual(statuses[0][1]["Cache-Control"], "no-store")
        self.assertEqual(json.loads(payload[0])["message"], "Sign in to continue")
