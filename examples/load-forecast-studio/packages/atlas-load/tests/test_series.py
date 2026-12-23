"""A series has no gaps, and keeps the time of each value through everything that is done with it."""

from datetime import UTC, datetime, timedelta, timezone

import numpy as np
import pytest
from atlas_load.series import HourlySeries, SeriesError, read_csv, write_csv

START = datetime(2026, 1, 5, tzinfo=UTC)


def series(*values: float) -> HourlySeries:
    return HourlySeries(START, np.array(values))


def test_each_value_keeps_its_hour() -> None:
    one = series(1, 2, 3)
    assert list(one)[-1] == (START + timedelta(hours=2), 3.0)
    assert one.end == START + timedelta(hours=3)
    assert one.index_of(one.end) == 3
    assert list(one.between(one.time_at(1), one.end).values) == [2, 3]
    assert one.last(1).start == one.time_at(2)


def test_only_what_follows_is_joined() -> None:
    one = series(1, 2)
    after = HourlySeries(one.end, np.array([3.0]))
    assert list(one.followed_by(after).values) == [1, 2, 3]
    with pytest.raises(SeriesError, match="missing"):
        after.followed_by(one)


@pytest.mark.parametrize(
    ("start", "values", "why"),
    [
        (datetime(2026, 1, 5), [1.0], "no time zone"),
        (START + timedelta(minutes=5), [1.0], "not on the hour"),
        (START, [1.0, np.nan], "2026-01-05T01:00:00"),
        (START, [[1.0], [2.0]], "no list"),
    ],
)
def test_refuses_what_is_no_series(start: datetime, values: list[float], why: str) -> None:
    with pytest.raises(SeriesError, match=why):
        HourlySeries(start, np.array(values))


def test_refuses_an_hour_it_does_not_hold() -> None:
    with pytest.raises(SeriesError, match="is no hour between"):
        series(1, 2).index_of(START - timedelta(hours=1))
    with pytest.raises(SeriesError, match="no last 3 hours"):
        series(1, 2).last(3)


def test_reads_the_csv_it_writes() -> None:
    one = series(1.25, -2, 3)
    again = read_csv(write_csv(one, "load"))
    assert again.start == one.start
    assert list(again.values) == [1.25, -2, 3]


def test_reads_a_csv_of_another_time_zone_and_without_a_heading() -> None:
    amsterdam = timezone(timedelta(hours=1))
    read = read_csv("2026-01-05T01:00:00+01:00,1\n2026-01-05T02:00:00+01:00,2\n")
    assert read.start == START == datetime(2026, 1, 5, 1, tzinfo=amsterdam)


@pytest.mark.parametrize(
    ("text", "why"),
    [
        ("time,load\n", "no hours"),
        ("2026-01-05T00:00,1\n2026-01-05T02:00,2\n", "Hour 2 is 2026-01-05T02:00"),
        ("2026-01-05T00:00,1\n2026-01-05T01:00\n", "has no value"),
        ("2026-01-05T00:00,1\nlater,2\n", "Hour 2 has no time"),
    ],
)
def test_says_what_is_wrong_with_a_csv(text: str, why: str) -> None:
    with pytest.raises(SeriesError, match=why):
        read_csv(text)
