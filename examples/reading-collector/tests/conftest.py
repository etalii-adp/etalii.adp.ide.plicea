"""What the tests share: a fixed moment, readings of one meter, and a collector with a head-end system in memory."""

from collections.abc import Callable, Iterator
from contextlib import ExitStack
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path

import httpx
import pytest

from reading_collector.collector import Collector
from reading_collector.head_end import HeadEndClient
from reading_collector.landing_zone import LandingZone
from reading_collector.readings import INTERVAL, Reading
from reading_collector.store import Store

METER = "M00412877"
NOON = datetime(2026, 3, 1, 12, tzinfo=UTC)


def reading(interval: int = 0, value: float = 1.0) -> Reading:
    """A reading of the meter, so many intervals after noon."""
    return Reading(meter_id=METER, read_at=NOON + INTERVAL * interval, value=value)


@dataclass
class Bench:
    """A collector with a head-end system that says what a test gives it, on a clock a test moves."""

    landing: Path
    store: Store
    items: list[dict[str, object]] = field(default_factory=list)
    now: datetime = NOON
    fails: bool = False

    def deliver(self, *readings: Reading) -> None:
        self.items += [one.model_dump(mode="json") for one in readings]

    def answer(self, request: httpx.Request) -> httpx.Response:
        if self.fails:
            return httpx.Response(503)
        if request.url.path == "/meters":
            return httpx.Response(200, json={"items": [METER], "next": None})
        since, until = (datetime.fromisoformat(request.url.params[name]) for name in ("from", "to"))
        inside = [item for item in self.items if since <= datetime.fromisoformat(str(item["read_at"])) < until]
        return httpx.Response(200, json={"items": inside, "next": None})


@pytest.fixture
def bench(tmp_path: Path) -> Iterator[Bench]:
    with Store() as store:
        yield Bench(tmp_path / "landing", store)


@pytest.fixture
def collector(bench: Bench, client: Callable[..., HeadEndClient]) -> Collector:
    return Collector(client(bench.answer), bench.store, LandingZone(bench.landing), lambda: bench.now)


@pytest.fixture
def client() -> Iterator[Callable[..., HeadEndClient]]:
    """Makes clients that ask a function instead of the network, and that do not wait."""
    with ExitStack() as clients:

        def make(answer: Callable[[httpx.Request], httpx.Response], waited: list[float] | None = None) -> HeadEndClient:
            wait = ([] if waited is None else waited).append
            transport = httpx.MockTransport(answer)
            return clients.enter_context(HeadEndClient("http://head-end/", "token", transport=transport, wait=wait))

        yield make
