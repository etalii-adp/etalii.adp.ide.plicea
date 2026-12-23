"""A forecast as an experienced operator makes one: from the days before that were most like the day to come."""

from dataclasses import dataclass
from datetime import date, datetime, timedelta

import numpy as np

from atlas_load.calendar import DayKind, day_kind, local
from atlas_load.models.base import Forecaster
from atlas_load.series import HOURS_PER_DAY, HourlySeries, Values
from atlas_load.simulation import History
from atlas_load.weather import Weather


@dataclass(frozen=True)
class PastDay:
    """A day of 24 hours of the history: what sort it was, its weather in two numbers, and its load."""

    day: date
    kind: DayKind
    warmth: float
    sun: float
    load: Values


class SimilarDays(Forecaster):
    """Each day is the mean of the days of its sort whose weather was nearest, the nearest weighing the most."""

    name = "Similar days"
    about = "The mean of the days before with the same sort of day and the nearest weather."

    # how far apart two days are: a degree weighs as much as this much sun, and as this many days between them
    SUN_PER_DEGREE = 28.0
    DAYS_PER_DEGREE = 45.0

    def __init__(self, days: int = 6) -> None:
        super().__init__()
        if days < 1:
            raise ValueError("It takes at least one similar day.")
        self.days = days
        self._past: list[PastDay] = []

    def learn(self, history: History) -> None:
        load = history.load
        self._past = []
        for at in range(len(load) - HOURS_PER_DAY, -1, -HOURS_PER_DAY):
            start = load.time_at(at)
            warmth, sun = _weather_of(history.weather, start)
            values = load.values[at : at + HOURS_PER_DAY]
            self._past.append(PastDay(start.date(), _kind_at(start), warmth, sun, values))

    def similar_to(self, start: datetime) -> list[tuple[PastDay, float]]:
        """The days most like the 24 hours from a time, the nearest first, each with how far it is, in degrees."""
        warmth, sun = _weather_of(self.history.weather, start)
        kind = _kind_at(start)
        candidates = [one for one in self._past if one.kind == kind] or self._past
        away = [
            (
                one,
                abs(one.warmth - warmth)
                + abs(one.sun - sun) / self.SUN_PER_DEGREE
                + abs((start.date() - one.day).days) / self.DAYS_PER_DEGREE,
            )
            for one in candidates
        ]
        return sorted(away, key=lambda pair: pair[1])[: self.days]

    def expect(self, hours: int) -> HourlySeries:
        load = self.history.load
        days: list[Values] = []
        for ahead in range(0, hours, HOURS_PER_DAY):
            near = self.similar_to(load.time_at(len(load) + ahead))
            weights = np.array([1 / (0.5 + away) for _, away in near])
            days.append(np.average([one.load for one, _ in near], axis=0, weights=weights))
        return HourlySeries(load.end, np.concatenate(days)[:hours])


def _kind_at(start: datetime) -> DayKind:
    """The sort of the 24 hours from a time: that of the day the middle of them is in."""
    return day_kind(local(start + timedelta(hours=12)).date())


def _weather_of(weather: Weather, start: datetime) -> tuple[float, float]:
    at = weather.temperature.index_of(start)
    hours = slice(at, at + HOURS_PER_DAY)
    return float(weather.temperature.values[hours].mean()), float(weather.sun.values[hours].mean())
