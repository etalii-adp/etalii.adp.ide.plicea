"""Finds what is missing, and estimates it where that is sound: between two readings that are not far apart."""

from collections.abc import Collection, Iterable, Mapping
from dataclasses import dataclass
from datetime import datetime, timedelta

from reading_collector.readings import INTERVAL, Reading, Window


@dataclass(frozen=True)
class Gap:
    """The intervals of a meter without a reading, one after the other."""

    meter_id: str
    since: datetime
    until: datetime

    @property
    def length(self) -> timedelta:
        return self.until - self.since


def find_gaps(meter_id: str, present: Collection[datetime], window: Window) -> list[Gap]:
    gaps: list[Gap] = []
    since: datetime | None = None
    for moment in window.intervals():
        if moment not in present:
            since = since or moment
        elif since:
            gaps.append(Gap(meter_id, since, moment))
            since = None
    if since:
        gaps.append(Gap(meter_id, since, window.until))
    return gaps


def estimate(gap: Gap, readings: Mapping[datetime, Reading], longest: timedelta) -> list[Reading]:
    """A straight line between the readings on both sides, or nothing where one is missing or they are far apart."""
    before, after = readings.get(gap.since - INTERVAL), readings.get(gap.until)
    if gap.length > longest or before is None or after is None or before.unit != after.unit:
        return []
    steps = gap.length // INTERVAL + 1
    return [
        Reading(
            meter_id=gap.meter_id,
            read_at=gap.since + INTERVAL * (step - 1),
            value=round(before.value + (after.value - before.value) * step / steps, 3),
            unit=before.unit,
            quality="estimated",
        )
        for step in range(1, steps)
    ]


def estimate_all(gaps: Iterable[Gap], readings: Mapping[datetime, Reading], longest: timedelta) -> list[Reading]:
    return [reading for gap in gaps for reading in estimate(gap, readings, longest)]
