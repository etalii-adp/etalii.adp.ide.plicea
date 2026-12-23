"""What every forecaster does."""

from abc import ABC, abstractmethod

from atlas_load.series import HourlySeries, SeriesError
from atlas_load.simulation import History


class NotTrained(RuntimeError):
    """A forecaster asked for a forecast before it learned from a history."""


class Forecaster(ABC):
    """Learns from a history (`train`), and says the load of the hours after it (`predict`)."""

    name: str
    about: str

    def __init__(self) -> None:
        self._history: History | None = None

    @property
    def history(self) -> History:
        if self._history is None:
            raise NotTrained(f"{self.name} has not learned from a history yet.")
        return self._history

    def train(self, history: History) -> "Forecaster":
        self._history = history
        self.learn(history)
        return self

    def predict(self, hours: int) -> HourlySeries:
        """The load of the hours after the history, as far ahead as the weather is known."""
        known = self.history.weather.temperature.end - self.history.now
        ahead = int(known.total_seconds() // 3600)
        if not 0 < hours <= ahead:
            raise SeriesError(f"The weather is known {ahead} hours ahead, which {hours} are not in.")
        return self.expect(hours)

    def learn(self, history: History) -> None:
        """Works out what the forecaster keeps of a history; one that only looks back keeps nothing more."""
        del history

    @abstractmethod
    def expect(self, hours: int) -> HourlySeries: ...
