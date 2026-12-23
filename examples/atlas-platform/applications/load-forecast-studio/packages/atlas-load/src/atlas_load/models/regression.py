"""A regression of the load on the calendar and the weather: which hour of which sort of day it is, how much there is to
heat and to cool, and what the sun brings."""

from functools import lru_cache

import numpy as np
import numpy.typing as npt

from atlas_load.calendar import DayKind, day_kind, local
from atlas_load.models.base import Forecaster
from atlas_load.series import HOURS_PER_DAY, HourlySeries, Values
from atlas_load.simulation import History
from atlas_load.weather import Weather

type Matrix = npt.NDArray[np.float64]


class WeatherRegression(Forecaster):
    """A ridge regression, in which the last weeks weigh more than the season before them."""

    name = "Weather regression"
    about = "What each hour of each sort of day takes, and what the cold, the heat and the sun do to it."

    def __init__(self, *, ridge: float = 1.0, half_life_days: float = 60.0) -> None:
        super().__init__()
        self.ridge = ridge
        self.half_life_days = half_life_days
        self._weights: Values = np.empty(0)
        self._scale: Values = np.empty(0)
        self._lately = 0.0

    def learn(self, history: History) -> None:
        load = history.load
        inputs = features(history.weather)[: len(load)]
        age = np.arange(len(load), 0, -1) / HOURS_PER_DAY
        recency = 0.5 ** (age / self.half_life_days)
        # inputs of one size, so that the ridge holds each of them back as much
        self._scale = np.maximum(np.abs(inputs).max(axis=0), 1e-9)
        scaled = inputs / self._scale
        weighted = scaled * recency[:, None]
        ridge = self.ridge * np.eye(inputs.shape[1])
        self._weights = np.linalg.solve(scaled.T @ weighted + ridge, weighted.T @ load.values)
        # what the last day was off, which the first hours to come are off as well
        self._lately = float((load.values - scaled @ self._weights)[-HOURS_PER_DAY:].mean())

    def expect(self, hours: int) -> HourlySeries:
        load = self.history.load
        inputs = features(self.history.weather)[len(load) : len(load) + hours] / self._scale
        fades = np.exp(-np.arange(hours) / 30)
        return HourlySeries(load.end, inputs @ self._weights + self._lately * fades)


@lru_cache(maxsize=16)
def features(weather: Weather) -> Matrix:
    """What the load of each hour is worked out from, a row for each hour. The forecasts of one weather share it."""
    times = [local(time) for time in weather.temperature.times()]
    rows = len(times)
    slot = np.array([day_kind(time.date()) * HOURS_PER_DAY + time.hour for time in times])
    calendar = np.zeros((rows, len(DayKind) * HOURS_PER_DAY))
    calendar[np.arange(rows), slot] = 1
    turned = 2 * np.pi * np.array([time.timetuple().tm_yday for time in times]) / 365.25
    # people are home in the evening, and heat and light more then
    evening = np.array([17 <= time.hour < 23 for time in times], dtype=np.float64)
    return np.column_stack(
        [
            calendar,
            weather.heating,
            weather.heating * evening,
            weather.cooling,
            weather.solar,
            np.sin(turned),
            np.cos(turned),
        ]
    )
