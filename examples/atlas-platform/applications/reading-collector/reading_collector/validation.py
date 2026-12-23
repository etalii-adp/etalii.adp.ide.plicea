"""Keeps out what the Meter reading schema refuses anyway, so that one bad meter does not hold up a whole file."""

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from pydantic import ValidationError

from reading_collector.readings import Reading, start_of_interval

# more than this in a quarter of an hour takes a heavier connection than a meter of this kind has
LARGEST_KWH = 25.0

PROBLEMS = {
    "meter_id": "the meter id is not M and eight digits",
    "read_at": "the moment is not a date and time with its time zone",
    "value": "the value is not a number of zero or more",
    "unit": "the unit is not kWh, kW or V",
    "quality": "the quality is not known",
}


@dataclass(frozen=True)
class Refused:
    """What was refused, as it was said, and why."""

    meter_id: str
    read_at: str
    value: str
    problem: str


def checked(item: Any, now: datetime) -> Reading | Refused:
    said = item if isinstance(item, dict) else {}
    try:
        reading = Reading.model_validate(said)
    except ValidationError as error:
        return refused(said, PROBLEMS[str(error.errors()[0]["loc"][0])])
    if reading.read_at != start_of_interval(reading.read_at):
        return refused(said, "the moment is not the start of a quarter of an hour")
    if reading.read_at > now:
        return refused(said, "the moment is in the future")
    if reading.unit == "kWh" and reading.value > LARGEST_KWH:
        return refused(said, f"the value is above {LARGEST_KWH:g} kWh in a quarter of an hour")
    return reading


def refused(said: dict[str, Any], problem: str) -> Refused:
    return Refused(str(said.get("meter_id", "")), str(said.get("read_at", "")), str(said.get("value", "")), problem)


def split_valid(items: Iterable[Any], now: datetime) -> tuple[list[Reading], list[Refused]]:
    valid: list[Reading] = []
    kept_out: list[Refused] = []
    for item in items:
        outcome = checked(item, now)
        if isinstance(outcome, Reading):
            valid.append(outcome)
        else:
            kept_out.append(outcome)
    return valid, kept_out
