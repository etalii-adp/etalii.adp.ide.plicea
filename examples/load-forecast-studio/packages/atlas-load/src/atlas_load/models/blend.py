"""Several forecasters as one: each weighs as much as it was right lately."""

from collections.abc import Sequence
from datetime import timedelta

import numpy as np

from atlas_load.models.base import Forecaster
from atlas_load.models.regression import WeatherRegression
from atlas_load.models.similar import SimilarDays
from atlas_load.series import HOURS_PER_DAY, HourlySeries
from atlas_load.simulation import History


class Blend(Forecaster):
    """Weighs its forecasters by how little each was off over the last days, which none of them had seen."""

    name = "Blend"
    about = "The regression and the similar days together, each weighing as much as it was right in the last week."

    def __init__(self, parts: Sequence[Forecaster] | None = None, *, checked_days: int = 7) -> None:
        super().__init__()
        self.parts = tuple(parts) if parts is not None else (WeatherRegression(), SimilarDays())
        if not self.parts:
            raise ValueError("There is nothing to blend.")
        self.checked_days = checked_days
        self.weights: tuple[float, ...] = tuple(1 / len(self.parts) for _ in self.parts)

    def learn(self, history: History) -> None:
        before = history.until(history.now - timedelta(days=self.checked_days))
        actual = history.load.last(self.checked_days * HOURS_PER_DAY)
        off = [
            float(np.abs(part.train(before).predict(len(actual)).values - actual.values).mean()) for part in self.parts
        ]
        right = [1 / max(one, 1e-6) ** 2 for one in off]
        self.weights = tuple(one / sum(right) for one in right)
        for part in self.parts:
            part.train(history)

    def expect(self, hours: int) -> HourlySeries:
        values = [weight * part.predict(hours).values for weight, part in zip(self.weights, self.parts, strict=True)]
        return HourlySeries(self.history.now, np.sum(values, axis=0))
