from datetime import timedelta

import pytest

from reading_collector.readings import Reading
from reading_collector.validation import Refused, checked, split_valid

from .conftest import METER, NOON

GOOD: dict[str, object] = {"meter_id": METER, "read_at": NOON.isoformat(), "value": 1.25, "unit": "kWh"}


def test_a_good_reading_is_taken() -> None:
    assert checked(GOOD, NOON) == Reading(meter_id=METER, read_at=NOON, value=1.25)


def test_a_moment_in_another_time_zone_is_the_same_moment() -> None:
    taken = checked({**GOOD, "read_at": "2026-03-01T13:00:00+01:00"}, NOON)
    assert isinstance(taken, Reading)
    assert taken.read_at.isoformat() == "2026-03-01T12:00:00+00:00"


@pytest.mark.parametrize(
    ("change", "problem"),
    [
        ({"meter_id": "X1"}, "the meter id is not M and eight digits"),
        ({"value": -1}, "the value is not a number of zero or more"),
        ({"value": "overflow"}, "the value is not a number of zero or more"),
        ({"value": 999.9}, "the value is above 25 kWh in a quarter of an hour"),
        ({"unit": "MWh"}, "the unit is not kWh, kW or V"),
        ({"read_at": "2026-03-01T12:00:00"}, "the moment is not a date and time with its time zone"),
        ({"read_at": "2026-03-01T11:52:00+00:00"}, "the moment is not the start of a quarter of an hour"),
        ({"read_at": (NOON + timedelta(hours=1)).isoformat()}, "the moment is in the future"),
    ],
)
def test_what_is_wrong_is_refused_with_its_reason(change: dict[str, object], problem: str) -> None:
    refused = checked({**GOOD, **change}, NOON)
    assert isinstance(refused, Refused)
    assert refused.problem == problem


def test_one_bad_item_does_not_hold_up_the_others() -> None:
    valid, refused = split_valid([GOOD, "nonsense", {**GOOD, "value": -1}], NOON)
    assert len(valid) == 1
    assert len(refused) == 2
