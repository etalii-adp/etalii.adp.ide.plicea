"""How the use of a day is spread over its hours, for each sort of use and each sort of day.

Each profile is made of a base and a few bumps, each with the hour it is highest, how wide it is and how high, and is
then scaled so that its mean is 1: a use of a year in MWh becomes MW with it.
"""

import numpy as np

from atlas_load.calendar import DayKind
from atlas_load.series import HOURS_PER_DAY, Values

type Bump = tuple[float, float, float]


def _profile(base: float, *bumps: Bump) -> Values:
    hours = np.arange(HOURS_PER_DAY) + 0.5
    values = np.full(HOURS_PER_DAY, base)
    for peak, width, height in bumps:
        # the day goes round: an evening bump reaches past midnight
        away = np.minimum(np.abs(hours - peak), HOURS_PER_DAY - np.abs(hours - peak))
        values += height * np.exp(-((away / width) ** 2) / 2)
    return np.asarray(values / values.mean(), dtype=np.float64)


HOMES = {
    DayKind.WORKDAY: _profile(0.45, (7.5, 1.1, 0.5), (18.5, 2.2, 1.1), (21.5, 1.8, 0.4)),
    DayKind.SATURDAY: _profile(0.5, (10.0, 2.2, 0.55), (18.5, 2.4, 0.9), (21.5, 2.0, 0.35)),
    DayKind.SUNDAY: _profile(0.5, (11.0, 2.4, 0.65), (18.0, 2.3, 0.95), (21.0, 1.8, 0.35)),
}
SHOPS = {
    DayKind.WORKDAY: _profile(0.35, (13.5, 3.6, 1.3)),
    DayKind.SATURDAY: _profile(0.35, (13.5, 3.2, 1.15)),
    DayKind.SUNDAY: _profile(0.4, (14.5, 2.4, 0.6)),
}
INDUSTRY = {
    DayKind.WORKDAY: _profile(0.7, (10.5, 2.8, 0.55), (15.0, 2.2, 0.35)),
    DayKind.SATURDAY: _profile(0.8, (10.5, 2.6, 0.2)),
    DayKind.SUNDAY: _profile(1.0),
}
CHARGING = {
    DayKind.WORKDAY: _profile(0.18, (19.0, 1.9, 1.6), (9.0, 1.2, 0.3)),
    DayKind.SATURDAY: _profile(0.25, (17.5, 3.2, 0.9)),
    DayKind.SUNDAY: _profile(0.25, (19.5, 2.6, 1.1)),
}
# how much of a working day is used on each sort of day
LEVEL = {
    "homes": {DayKind.WORKDAY: 1.0, DayKind.SATURDAY: 1.08, DayKind.SUNDAY: 1.12},
    "shops": {DayKind.WORKDAY: 1.0, DayKind.SATURDAY: 0.92, DayKind.SUNDAY: 0.55},
    "industry": {DayKind.WORKDAY: 1.0, DayKind.SATURDAY: 0.62, DayKind.SUNDAY: 0.5},
    "charging": {DayKind.WORKDAY: 1.0, DayKind.SATURDAY: 0.7, DayKind.SUNDAY: 0.85},
}
