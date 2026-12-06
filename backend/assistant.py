"""Optional general-purpose Gemini help. Booking facts never enter the provider request."""

import json
import os
import re
from collections import deque
from threading import Lock
from time import monotonic
from urllib.error import URLError
from urllib.request import Request

from .transport import open_request as urlopen

LANGUAGES = {"en": "English", "hi": "Hindi", "mr": "Marathi", "gu": "Gujarati"}
requests = deque()
lock = Lock()


def optional_answer(question, language):
    key = os.getenv("GEMINI_API_KEY")
    model = os.getenv("GEMINI_MODEL", "")
    if not key or not re.fullmatch(r"gemini-[a-z0-9.-]+", model):
        return None
    with lock:
        now = monotonic()
        while requests and requests[0] <= now - 60:
            requests.popleft()
        if len(requests) >= 12:
            return None
        requests.append(now)

    body = {
        "systemInstruction": {"parts": [{"text": (
            f"Answer in {LANGUAGES[language]} using at most 120 words. Give general passenger railway guidance. "
            "MAHSR Connect is a simulator. Do not guess live schedules, passenger records, platform assignments, "
            "prices or emergency instructions. If asked for private or current data, refer to My journey. "
            "Do not request personal details or credentials."
        )}]},
        "contents": [{"role": "user", "parts": [{"text": question}]}],
        "generationConfig": {"maxOutputTokens": 300},
    }
    request = Request(
        f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json", "x-goog-api-key": key},
        method="POST",
    )
    try:
        with urlopen(request, timeout=6) as response:
            data = json.load(response)
        parts = data["candidates"][0]["content"]["parts"]
        return " ".join(piece["text"] for piece in parts if "text" in piece and not piece.get("thought")).strip()[:1000] or None
    except (URLError, TimeoutError, ValueError, KeyError, IndexError, TypeError):
        return None
