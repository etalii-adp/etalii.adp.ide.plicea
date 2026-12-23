"""The days as the use of electricity knows them: a working day, a Saturday, or a Sunday, as every public holiday is."""

from datetime import date, datetime, timedelta
from enum import IntEnum
from functools import cache
from zoneinfo import ZoneInfo

AMSTERDAM = ZoneInfo("Europe/Amsterdam")


class DayKind(IntEnum):
    WORKDAY = 0
    SATURDAY = 1
    SUNDAY = 2


def easter(year: int) -> date:
    """Easter Sunday of a year, by the rule of Gauss for the Gregorian calendar."""
    golden = year % 19
    century, rest = divmod(year, 100)
    epact = (century - century // 4 - (8 * century + 13) // 25 + 19 * golden + 15) % 30
    epact -= (epact // 28) * (1 - (29 // (epact + 1)) * ((21 - golden) // 11))
    weekday = (year + year // 4 + epact + 2 - century + century // 4) % 7
    days = epact - weekday
    month = 3 + (days + 40) // 44
    return date(year, month, days + 28 - 31 * (month // 4))


@cache
def holidays(year: int) -> dict[date, str]:
    """The public holidays of the Netherlands in a year."""
    sunday = easter(year)
    kings_day = date(year, 4, 27)
    if kings_day.weekday() == 6:
        kings_day -= timedelta(days=1)
    return {
        date(year, 1, 1): "New Year's Day",
        sunday: "Easter Sunday",
        sunday + timedelta(days=1): "Easter Monday",
        kings_day: "King's Day",
        sunday + timedelta(days=39): "Ascension Day",
        sunday + timedelta(days=49): "Whit Sunday",
        sunday + timedelta(days=50): "Whit Monday",
        date(year, 12, 25): "Christmas Day",
        date(year, 12, 26): "Boxing Day",
    }


def day_kind(day: date) -> DayKind:
    if day in holidays(day.year) or day.weekday() == 6:
        return DayKind.SUNDAY
    return DayKind.SATURDAY if day.weekday() == 5 else DayKind.WORKDAY


def local(time: datetime) -> datetime:
    """A time as the clocks in the supply areas show it."""
    return time.astimezone(AMSTERDAM)
