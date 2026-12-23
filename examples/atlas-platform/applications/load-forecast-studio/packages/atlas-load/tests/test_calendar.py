"""The days are told apart as the use of electricity does."""

from datetime import date

import pytest
from atlas_load.calendar import DayKind, day_kind, easter, holidays


@pytest.mark.parametrize(
    ("year", "day"),
    [(2000, date(2000, 4, 23)), (2024, date(2024, 3, 31)), (2025, date(2025, 4, 20)), (2038, date(2038, 4, 25))],
)
def test_easter(year: int, day: date) -> None:
    assert easter(year) == day


def test_kings_day_is_never_on_a_sunday() -> None:
    assert holidays(2025)[date(2025, 4, 26)] == "King's Day"
    assert holidays(2026)[date(2026, 4, 27)] == "King's Day"


@pytest.mark.parametrize(
    ("day", "kind"),
    [
        (date(2026, 1, 20), DayKind.WORKDAY),
        (date(2026, 1, 24), DayKind.SATURDAY),
        (date(2026, 1, 25), DayKind.SUNDAY),
        (date(2026, 5, 14), DayKind.SUNDAY),
    ],
)
def test_a_holiday_is_as_a_sunday(day: date, kind: DayKind) -> None:
    assert day_kind(day) is kind
