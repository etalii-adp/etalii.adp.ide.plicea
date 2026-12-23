from datetime import timedelta

from reading_collector.gaps import Gap, estimate, find_gaps
from reading_collector.readings import INTERVAL, Window

from .conftest import METER, NOON, reading

HOUR = timedelta(hours=1)


def test_a_window_without_a_reading_is_one_gap() -> None:
    assert find_gaps(METER, [], Window(NOON, NOON + HOUR)) == [Gap(METER, NOON, NOON + HOUR)]


def test_gaps_are_found_between_and_after_readings() -> None:
    present = [NOON, NOON + INTERVAL * 2]
    assert find_gaps(METER, present, Window(NOON, NOON + HOUR)) == [
        Gap(METER, NOON + INTERVAL, NOON + INTERVAL * 2),
        Gap(METER, NOON + INTERVAL * 3, NOON + HOUR),
    ]


def test_a_window_that_starts_within_an_interval_begins_at_the_next() -> None:
    assert next(Window(NOON + timedelta(minutes=1), NOON + HOUR).intervals()) == NOON + INTERVAL


def test_a_short_gap_is_filled_with_a_straight_line() -> None:
    readings = {one.read_at: one for one in (reading(0, 1.0), reading(4, 3.0))}
    filled = estimate(Gap(METER, NOON + INTERVAL, NOON + INTERVAL * 4), readings, HOUR)
    assert [one.value for one in filled] == [1.5, 2.0, 2.5]
    assert {one.quality for one in filled} == {"estimated"}
    assert [one.read_at for one in filled] == [NOON + INTERVAL * step for step in (1, 2, 3)]


def test_a_gap_that_is_too_long_stays_open() -> None:
    readings = {one.read_at: one for one in (reading(0), reading(4))}
    assert estimate(Gap(METER, NOON + INTERVAL, NOON + INTERVAL * 4), readings, INTERVAL * 2) == []


def test_a_gap_with_no_reading_after_it_stays_open() -> None:
    gap = Gap(METER, NOON + INTERVAL, NOON + INTERVAL * 2)
    assert estimate(gap, {NOON: reading()}, HOUR) == []
