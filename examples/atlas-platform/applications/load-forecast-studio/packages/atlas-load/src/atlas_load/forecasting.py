"""A forecast as a person uses it: the load that is expected, and the band it stays in nine times out of ten."""

from collections.abc import Callable
from dataclasses import dataclass
from types import MappingProxyType

import numpy as np

from atlas_load.backtest import errors_of
from atlas_load.models import Blend, Forecaster, LastWeek, SimilarDays, WeatherRegression
from atlas_load.series import HOURS_PER_DAY, HourlySeries
from atlas_load.simulation import History

#: The forecasters a person chooses from, each by its id.
MODELS: MappingProxyType[str, Callable[[], Forecaster]] = MappingProxyType(
    {"blend": Blend, "regression": WeatherRegression, "similar-days": SimilarDays, "last-week": LastWeek}
)
#: The share of the hours the band is meant to hold.
WITHIN = 0.9


@dataclass(frozen=True)
class Forecast:
    """The load expected of the hours to come (MW), and the band around it."""

    model: str
    expected: HourlySeries
    low: HourlySeries
    high: HourlySeries

    def __len__(self) -> int:
        return len(self.expected)


def forecaster_of(id: str) -> Callable[[], Forecaster]:
    """A forecaster by its id; refused in words where there is none."""
    try:
        return MODELS[id]
    except KeyError:
        raise KeyError(f"There is no model {id}: there are {', '.join(MODELS)}.") from None


def forecast(history: History, *, hours: int = 48, model: str = "blend", checks: int = 10) -> Forecast:
    """Forecasts the hours after a history. The band is what the model was off by in its last forecasts, for each day
    ahead: the further ahead, the wider."""
    make = forecaster_of(model)
    expected = make().train(history).predict(hours)
    was, came = errors_of(history, make, hours=hours, forecasts=checks)
    off = came - was
    low, high = np.empty(hours), np.empty(hours)
    for at in range(0, hours, HOURS_PER_DAY):
        day = slice(at, at + HOURS_PER_DAY)
        low[day], high[day] = np.quantile(off[:, day], [(1 - WITHIN) / 2, (1 + WITHIN) / 2])
    # the expected load is in its own band, also where the model leaned to one side
    return Forecast(
        model=make().name,
        expected=expected,
        low=expected.replaced(expected.values + np.minimum(low, 0)),
        high=expected.replaced(expected.values + np.maximum(high, 0)),
    )
