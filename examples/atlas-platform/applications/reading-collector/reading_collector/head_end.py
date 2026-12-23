"""The head-end system: where the smart meters deliver what they measured."""

import logging
import time
from collections.abc import Callable, Iterator
from typing import Any, Self

import httpx

from reading_collector.readings import Window

log = logging.getLogger(__name__)

ATTEMPTS = 5
BUSY = {429, 500, 502, 503, 504}


class HeadEndError(Exception):
    """The head-end system cannot be asked, said so that a person can act on it."""


class HeadEndClient:
    def __init__(
        self,
        url: str,
        token: str,
        *,
        transport: httpx.BaseTransport | None = None,
        wait: Callable[[float], None] = time.sleep,
    ) -> None:
        self._http = httpx.Client(
            base_url=url, headers={"Authorization": f"Bearer {token}"}, timeout=30, transport=transport
        )
        self._wait = wait

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *exc: object) -> None:
        self._http.close()

    def meters(self) -> list[str]:
        """The meters that ought to deliver."""
        return [str(meter) for meter in self._pages("meters", {})]

    def readings(self, window: Window) -> Iterator[Any]:
        """Everything the head-end system has for a window, as it says it: nothing of it is checked yet."""
        return self._pages("readings", {"from": window.since.isoformat(), "to": window.until.isoformat()})

    def _pages(self, path: str, question: dict[str, str]) -> Iterator[Any]:
        page: str | None = "1"
        while page:
            body = self._ask(path, {**question, "page": page})
            if not isinstance(body, dict) or not isinstance(body.get("items"), list):
                raise HeadEndError(f"The head-end system answered {path} with something that is not a page of items.")
            yield from body["items"]
            following = body.get("next")
            page = str(following) if following else None

    def _ask(self, path: str, question: dict[str, str]) -> object:
        """Asks again when the head-end system is busy, and waits twice as long every time."""
        problem = ""
        for attempt in range(ATTEMPTS):
            if attempt:
                self._wait(0.5 * 2 ** (attempt - 1))
            try:
                response = self._http.get(path, params=question)
            except httpx.TransportError as error:
                problem = f"it cannot be reached ({error})"
            else:
                if response.status_code in BUSY:
                    problem = f"it is busy (status {response.status_code})"
                elif response.status_code in (401, 403):
                    raise HeadEndError("The head-end system refused the token: check COLLECTOR_HEAD_END_TOKEN.")
                elif not response.is_success:
                    raise HeadEndError(f"The head-end system refused {path} with status {response.status_code}.")
                else:
                    return self._body(path, response)
            log.debug("attempt %d for %s: %s", attempt + 1, path, problem)
        raise HeadEndError(f"The head-end system did not answer {path} after {ATTEMPTS} attempts: {problem}.")

    def _body(self, path: str, response: httpx.Response) -> object:
        try:
            body: object = response.json()
        except ValueError as error:
            raise HeadEndError(f"The head-end system answered {path} with something that is not JSON.") from error
        return body
