"""What the transformers of an area carry, and what to do where that is less than the load to come.

Most cars are full long before they leave: their charging can wait. A share of it is moved out of the hours over
capacity into the emptiest hours of the same night, so that every car is as full in the morning.
"""

from dataclasses import dataclass
from datetime import datetime

import numpy as np

from atlas_load.area import SupplyArea
from atlas_load.calendar import day_kind, local
from atlas_load.profiles import CHARGING, LEVEL
from atlas_load.series import HOURS_PER_DAY, HourlySeries, Values
from atlas_load.simulation import CAR_MW

# a night of charging ends when most people leave
LEAVES_AT = 7
LEAST_MOVED = 1e-6


@dataclass(frozen=True)
class CapacityPlan:
    """The load as it would be, and as it is once charging was moved (MW)."""

    capacity: float
    before: HourlySeries
    after: HourlySeries

    @property
    def over_before(self) -> list[datetime]:
        """The hours over capacity where nothing is done."""
        return _over(self.before, self.capacity)

    @property
    def over_after(self) -> list[datetime]:
        """The hours that are still over capacity."""
        return _over(self.after, self.capacity)

    @property
    def moved_mwh(self) -> float:
        """What is charged at another hour (MWh)."""
        return float(np.maximum(self.before.values - self.after.values, 0).sum())

    @property
    def headroom(self) -> float:
        """What the highest hour leaves of the capacity (MW), taken or fed back; less than 0 where it is over."""
        return self.capacity - float(np.abs(self.after.values).max())


def charging_of(area: SupplyArea, hours: HourlySeries) -> Values:
    """What the cars of an area take in some hours where nobody tells them to wait (MW)."""
    values = np.empty(len(hours))
    for at, time in enumerate(map(local, hours.times())):
        kind = day_kind(time.date())
        values[at] = area.cars * CAR_MW * CHARGING[kind][time.hour] * LEVEL["charging"][kind]
    return values


def plan_charging(area: SupplyArea, load: HourlySeries, *, flexible: float = 0.0) -> CapacityPlan:
    """Moves the share `flexible` of the charging (0 to 1) out of the hours over capacity, each to the emptiest hours
    until the cars leave, and never puts an hour over capacity with it."""
    if not 0 <= flexible <= 1:
        raise ValueError(f"A share of {flexible} is not between 0 and 1.")
    values = load.values.copy()
    movable = charging_of(area, load) * flexible
    for hour in np.flatnonzero(values > area.capacity_mw):
        wants = min(values[hour] - area.capacity_mw, movable[hour])
        night = np.arange(hour + 1, _leaves(load, int(hour)))
        for other in night[np.argsort(values[night], kind="stable")]:
            if wants <= LEAST_MOVED:
                break
            moved = min(wants, max(area.capacity_mw - values[other], 0))
            values[hour] -= moved
            values[other] += moved
            wants -= moved
    return CapacityPlan(area.capacity_mw, load, load.replaced(values))


def _leaves(load: HourlySeries, hour: int) -> int:
    """The place of the hour the cars leave after an hour, or the end of the load."""
    for later in range(hour + 1, min(hour + HOURS_PER_DAY, len(load))):
        if local(load.time_at(later)).hour == LEAVES_AT:
            return later
    return min(hour + HOURS_PER_DAY, len(load))


def _over(load: HourlySeries, capacity: float) -> list[datetime]:
    return [time for time, value in load if abs(value) > capacity + LEAST_MOVED]
