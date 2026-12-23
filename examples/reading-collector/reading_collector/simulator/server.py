"""Serves the made-up meters over HTTP, as a head-end system does: with a token, in pages, and busy at times."""

import json
import secrets
from collections.abc import Callable, Iterator, Sequence
from contextlib import contextmanager
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from itertools import count
from threading import Thread
from typing import Any
from urllib.parse import parse_qs, urlsplit

from reading_collector.readings import Window, in_utc
from reading_collector.simulator.meters import SimulatedMeters

PAGE = 500


class HeadEndServer(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(
        self, port: int, token: str, meters: SimulatedMeters, clock: Callable[[], datetime], busy_every: int = 9
    ) -> None:
        """Listens on this computer only; port 0 takes a free one. Every so many questions it is too busy to answer."""
        super().__init__(("127.0.0.1", port), Handler)
        self.token = token
        self.meters = meters
        self.clock = clock
        self._busy_every = busy_every
        self._asked = count(1)

    @property
    def url(self) -> str:
        return f"http://127.0.0.1:{self.server_address[1]}/"

    def is_busy(self) -> bool:
        return bool(self._busy_every) and next(self._asked) % self._busy_every == 0


class Handler(BaseHTTPRequestHandler):
    server: HeadEndServer

    def do_GET(self) -> None:
        asked = urlsplit(self.path)
        question = {name: values[0] for name, values in parse_qs(asked.query).items()}
        given = self.headers.get("Authorization", "").encode()
        if not secrets.compare_digest(given, f"Bearer {self.server.token}".encode()):
            self._answer(401, {"error": "the token is not known"})
        elif self.server.is_busy():
            self._answer(503, {"error": "busy, ask again"})
        else:
            try:
                items = self._items(asked.path, question)
                page = int(question.get("page", "1"))
            except (KeyError, ValueError):
                self._answer(400, {"error": "from, to and page are not what they should be"})
                return
            if items is None:
                self._answer(404, {"error": "there is nothing here"})
            else:
                self._answer(200, page_of(items, page))

    def _items(self, path: str, question: dict[str, str]) -> Sequence[object] | None:
        if path == "/meters":
            return self.server.meters.ids()
        if path == "/readings":
            window = Window(moment(question["from"]), moment(question["to"]))
            return list(self.server.meters.delivered(window, self.server.clock()))
        return None

    def _answer(self, status: int, body: dict[str, object]) -> None:
        content = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def log_message(self, format: str, *args: Any) -> None:
        """Says nothing: what is asked is seen at the side of the collector."""


def moment(said: str) -> datetime:
    return in_utc(datetime.fromisoformat(said))


def page_of(items: Sequence[object], page: int) -> dict[str, object]:
    if page < 1:
        raise ValueError("pages are counted from 1")
    end = page * PAGE
    return {"items": items[end - PAGE : end], "next": page + 1 if end < len(items) else None}


@contextmanager
def running(server: HeadEndServer) -> Iterator[HeadEndServer]:
    """Answers in the background for as long as it is needed."""
    thread = Thread(target=server.serve_forever, name="head-end", daemon=True)
    thread.start()
    try:
        yield server
    finally:
        server.shutdown()
        server.server_close()
        thread.join()
