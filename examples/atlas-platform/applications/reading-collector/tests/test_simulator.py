"""The collector against the simulated head-end system, over HTTP."""

from datetime import timedelta
from pathlib import Path

import httpx
import pytest

from reading_collector.collector import Collector
from reading_collector.head_end import HeadEndClient, HeadEndError
from reading_collector.landing_zone import LandingZone
from reading_collector.readings import Window
from reading_collector.simulator.meters import SimulatedMeters
from reading_collector.simulator.server import HeadEndServer, running
from reading_collector.store import Store

from .conftest import NOON

DAY = Window(NOON - timedelta(hours=24), NOON)


def test_the_same_seed_gives_the_same_readings() -> None:
    assert list(SimulatedMeters(3).delivered(DAY, NOON)) == list(SimulatedMeters(3).delivered(DAY, NOON))
    assert list(SimulatedMeters(3).delivered(DAY, NOON)) != list(SimulatedMeters(3, seed=8).delivered(DAY, NOON))


def test_without_faults_every_meter_delivers_every_interval() -> None:
    assert len(list(SimulatedMeters(3, faults=False).delivered(DAY, NOON))) == 3 * 96


def test_late_readings_arrive_in_the_end() -> None:
    meters = SimulatedMeters(20)
    assert len(list(meters.delivered(DAY, NOON))) < len(list(meters.delivered(DAY, NOON + timedelta(hours=6))))


def test_a_day_is_collected_over_http_though_the_head_end_is_busy_at_times(tmp_path: Path) -> None:
    server = HeadEndServer(0, "secret", SimulatedMeters(12, faults=False), lambda: NOON, busy_every=2)
    with (
        running(server),
        HeadEndClient(server.url, "secret", wait=lambda seconds: None) as head_end,
        Store() as store,
    ):
        run = Collector(head_end, store, LandingZone(tmp_path), lambda: NOON).collect()
    assert (run.collected, run.estimated, run.refused) == (12 * 96, 0, 0)


def test_a_wrong_token_and_a_wrong_question_are_refused() -> None:
    server = HeadEndServer(0, "secret", SimulatedMeters(1), lambda: NOON, busy_every=0)
    with running(server):
        with HeadEndClient(server.url, "guess") as head_end, pytest.raises(HeadEndError, match="refused the token"):
            head_end.meters()
        known = {"Authorization": "Bearer secret"}
        assert httpx.get(f"{server.url}readings", headers=known).status_code == 400
        assert httpx.get(f"{server.url}elsewhere", headers=known).status_code == 404
