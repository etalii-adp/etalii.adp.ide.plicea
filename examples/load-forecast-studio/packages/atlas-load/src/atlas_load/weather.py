"""The weather as the load feels it: how much there is to heat and to cool, and what the solar panels bring."""

from dataclasses import dataclass
from datetime import datetime

import numpy as np

from atlas_load.series import HourlySeries, SeriesError, Values

HEATS_BELOW = 16.0
COOLS_ABOVE = 22.0
FULL_SUN = 1000.0


@dataclass(frozen=True)
class Weather:
    """The temperature (degrees Celsius) and the sun on a flat square metre (W/m2) of the same hours."""

    temperature: HourlySeries
    sun: HourlySeries

    def __post_init__(self) -> None:
        if self.temperature.start != self.sun.start or len(self.temperature) != len(self.sun):
            raise SeriesError("The temperature and the sun are of different hours.")

    def __len__(self) -> int:
        return len(self.temperature)

    @property
    def start(self) -> datetime:
        return self.temperature.start

    @property
    def heating(self) -> Values:
        """The degrees there are to heat, felt slowly, as a house does: the last day weighs as much as the hour."""
        cold = np.maximum(HEATS_BELOW - self.temperature.values, 0)
        return (cold + trailing_mean(cold, 24)) / 2

    @property
    def cooling(self) -> Values:
        """The degrees there are to cool."""
        return np.maximum(self.temperature.values - COOLS_ABOVE, 0)

    @property
    def solar(self) -> Values:
        """What a solar panel brings, as a part of what it brings in full sun; a warm panel brings a little less."""
        warm = np.maximum(self.temperature.values - 15, 0) * 0.004
        return self.sun.values / FULL_SUN * (1 - warm)

    def between(self, start: datetime, end: datetime) -> "Weather":
        return Weather(self.temperature.between(start, end), self.sun.between(start, end))


def trailing_mean(values: Values, hours: int) -> Values:
    """The mean of each hour and those before it, as many as there are, up to `hours`."""
    total = np.concatenate([[0.0], np.cumsum(values)])
    ends = np.arange(1, len(values) + 1)
    starts = np.maximum(ends - hours, 0)
    return np.asarray((total[ends] - total[starts]) / (ends - starts), dtype=np.float64)
