from datetime import timedelta

import pytest

from reading_collector.collector import Collector
from reading_collector.head_end import HeadEndError
from reading_collector.readings import INTERVAL

from .conftest import METER, NOON, Bench, reading


def lines(bench: Bench, file: str | None) -> list[str]:
    assert file
    return (bench.landing / file).read_text().splitlines()[1:]


def test_the_first_run_collects_a_day(bench: Bench, collector: Collector) -> None:
    bench.deliver(reading(-1), reading(-96), reading(-97))
    run = collector.collect()
    assert run.window.since == NOON - timedelta(hours=24)
    assert run.collected == 2


def test_only_intervals_that_are_over_are_asked_for(bench: Bench, collector: Collector) -> None:
    bench.now = NOON + timedelta(minutes=14)
    assert collector.next_window().until == NOON


def test_what_was_handed_over_is_not_handed_over_again(bench: Bench, collector: Collector) -> None:
    bench.deliver(reading(-2), reading(-1))
    collector.collect()
    again = collector.collect()
    assert (again.collected, again.file) == (0, None)
    assert len(list(bench.landing.glob("*.csv"))) == 1


def test_a_gap_is_estimated_and_corrected_when_the_reading_comes_late(bench: Bench, collector: Collector) -> None:
    bench.deliver(reading(-3, 1.0), reading(-1, 2.0))
    first = collector.collect()
    assert first.estimated == 1
    assert f"{METER},2026-03-01T11:30:00+00:00,1.5,kWh,15,estimated" in lines(bench, first.file)

    bench.deliver(reading(-2, 1.8), reading(0, 2.2))
    bench.now += INTERVAL
    second = collector.collect()
    assert lines(bench, second.file) == [
        f"{METER},2026-03-01T11:30:00+00:00,1.8,kWh,15,ok",
        f"{METER},2026-03-01T12:00:00+00:00,2.2,kWh,15,ok",
    ]


def test_what_is_refused_is_reported_once(bench: Bench, collector: Collector) -> None:
    bench.items.append({"meter_id": METER, "read_at": reading(-1).read_at.isoformat(), "value": -1})
    first = collector.collect()
    assert (first.refused, first.collected, first.file) == (1, 0, None)
    assert collector.collect().refused == 0
    assert len(list((bench.landing / "refused").iterdir())) == 1


def test_a_run_after_a_failed_one_collects_what_it_missed(bench: Bench, collector: Collector) -> None:
    collector.collect()
    bench.now += timedelta(hours=10)
    bench.fails = True
    with pytest.raises(HeadEndError, match="busy"):
        collector.collect()
    bench.fails = False
    assert collector.next_window().since == NOON - collector.lookback
