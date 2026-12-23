"""How far a forecaster was off, had it been used before: it forecasts from each of the last days what came after it."""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import timedelta

import numpy as np
import numpy.typing as npt

from atlas_load.models import Forecaster
from atlas_load.series import HOURS_PER_DAY
from atlas_load.simulation import History

type Errors = npt.NDArray[np.float64]


@dataclass(frozen=True)
class Score:
    """What a forecaster was off by, over every forecast it made (MW), and at the highest hour of each day."""

    model: str
    forecasts: int
    mean_off: float
    root_mean_square: float
    percent_off: float
    leans: float
    peak_off: float
    by_day_ahead: tuple[float, ...]


def errors_of(history: History, make: Callable[[], Forecaster], *, hours: int, forecasts: int) -> tuple[Errors, Errors]:
    """What was forecast and what it came to, a row for each forecast: one from every day before the last `hours`."""
    days = -(-hours // HOURS_PER_DAY)
    first = history.now - timedelta(days=days + forecasts - 1)
    if forecasts < 1 or (first - history.load.start).days < 28:
        raise ValueError(f"The history of {len(history.load) // 24} days is too short for {forecasts} forecasts of it.")
    expected, actual = [], []
    for day in range(forecasts):
        now = first + timedelta(days=day)
        expected.append(make().train(history.until(now)).predict(hours).values)
        actual.append(history.load.between(now, now + timedelta(hours=hours)).values)
    return np.array(expected), np.array(actual)


def backtest(history: History, make: Callable[[], Forecaster], *, hours: int = 48, forecasts: int = 14) -> Score:
    """Scores a forecaster over the last days of a history. Each forecast starts anew, from what was known then."""
    expected, actual = errors_of(history, make, hours=hours, forecasts=forecasts)
    off = expected - actual
    days = [slice(at, at + HOURS_PER_DAY) for at in range(0, hours, HOURS_PER_DAY)]
    peaks = [np.abs(expected[:, day].max(axis=1) - actual[:, day].max(axis=1)).mean() for day in days]
    return Score(
        model=make().name,
        forecasts=forecasts,
        mean_off=float(np.abs(off).mean()),
        root_mean_square=float(np.sqrt((off**2).mean())),
        # against the mean load: that of an hour may be nothing where the panels bring as much as is used
        percent_off=float(100 * np.abs(off).mean() / np.abs(actual).mean()),
        leans=float(off.mean()),
        peak_off=float(np.mean(peaks)),
        by_day_ahead=tuple(float(np.abs(off[:, day]).mean()) for day in days),
    )
