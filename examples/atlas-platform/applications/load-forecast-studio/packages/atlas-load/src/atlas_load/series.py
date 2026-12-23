"""A series of hourly values without gaps: the shape every load, temperature and forecast has here."""

import csv
import io
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Self

import numpy as np
import numpy.typing as npt

type Values = npt.NDArray[np.float64]

HOUR = timedelta(hours=1)
HOURS_PER_DAY = 24
HOURS_PER_WEEK = 7 * HOURS_PER_DAY


class SeriesError(ValueError):
    """A series that cannot be: one with a gap, a value that is no number, or a time off the hour."""


@dataclass(frozen=True, eq=False)
class HourlySeries:
    """Values of consecutive hours, the first of which starts at `start` (UTC)."""

    start: datetime
    values: Values

    def __post_init__(self) -> None:
        if self.start.tzinfo is None:
            raise SeriesError(f"The start {self.start.isoformat()} has no time zone.")
        if self.start != self.start.replace(minute=0, second=0, microsecond=0):
            raise SeriesError(f"The start {self.start.isoformat()} is not on the hour.")
        if self.values.ndim != 1:
            raise SeriesError("The values are no list.")
        if not np.isfinite(self.values).all():
            at = int(np.argmin(np.isfinite(self.values)))
            raise SeriesError(f"The value of {self.time_at(at).isoformat()} is no number.")

    def __len__(self) -> int:
        return len(self.values)

    def __iter__(self) -> Iterator[tuple[datetime, float]]:
        for at, value in enumerate(self.values):
            yield self.time_at(at), float(value)

    @property
    def end(self) -> datetime:
        """The start of the hour after the last."""
        return self.time_at(len(self))

    def time_at(self, index: int) -> datetime:
        """The start of an hour, by its place in the series."""
        return self.start + index * HOUR

    def times(self) -> list[datetime]:
        return [self.time_at(at) for at in range(len(self))]

    def index_of(self, time: datetime) -> int:
        """The place of an hour in the series; the place after the last for its end."""
        hours, rest = divmod(time - self.start, HOUR)
        if rest or not 0 <= hours <= len(self):
            raise SeriesError(
                f"{time.isoformat()} is no hour between {self.start.isoformat()} and {self.end.isoformat()}."
            )
        return hours

    def between(self, start: datetime, end: datetime) -> Self:
        """The hours from one time up to another."""
        return type(self)(start, self.values[self.index_of(start) : self.index_of(end)])

    def last(self, hours: int) -> Self:
        """The last hours of the series."""
        if not 0 < hours <= len(self):
            raise SeriesError(f"There are no last {hours} hours in {len(self)}.")
        return type(self)(self.time_at(len(self) - hours), self.values[-hours:])

    def followed_by(self, other: "HourlySeries") -> Self:
        """This series with another right after it."""
        if other.start != self.end:
            raise SeriesError(f"The hours from {self.end.isoformat()} to {other.start.isoformat()} are missing.")
        return type(self)(self.start, np.concatenate([self.values, other.values]))

    def replaced(self, values: Values) -> Self:
        """Other values for the same hours."""
        if values.shape != self.values.shape:
            raise SeriesError(f"{len(values)} values do not fit {len(self)} hours.")
        return type(self)(self.start, values)


def read_csv(text: str) -> HourlySeries:
    """Reads a CSV with a line for each hour: its time (ISO 8601, UTC where it names no zone) and its value."""
    rows = [row for row in csv.reader(io.StringIO(text)) if row]
    if rows and not _is_time(rows[0][0]):
        rows = rows[1:]
    if not rows:
        raise SeriesError("The file holds no hours.")
    values: list[float] = []
    start = _time_of(rows[0][0], 1)
    for at, row in enumerate(rows):
        time = _time_of(row[0], at + 1)
        if time != start + at * HOUR:
            raise SeriesError(f"Hour {at + 1} is {time.isoformat()}, and {(start + at * HOUR).isoformat()} was next.")
        try:
            values.append(float(row[1]))
        except (IndexError, ValueError):
            raise SeriesError(f"Hour {at + 1}, {time.isoformat()}, has no value.") from None
    return HourlySeries(start, np.array(values))


def write_csv(series: HourlySeries, heading: str = "value") -> str:
    """Writes a series as `read_csv` reads it."""
    lines = [f"time,{heading}", *(f"{time.isoformat()},{value:.4f}" for time, value in series)]
    return "\n".join(lines) + "\n"


def _is_time(text: str) -> bool:
    try:
        datetime.fromisoformat(text)
    except ValueError:
        return False
    return True


def _time_of(text: str, hour: int) -> datetime:
    try:
        time = datetime.fromisoformat(text)
    except ValueError:
        raise SeriesError(f"Hour {hour} has no time: {text!r}.") from None
    return time.replace(tzinfo=UTC) if time.tzinfo is None else time.astimezone(UTC)
