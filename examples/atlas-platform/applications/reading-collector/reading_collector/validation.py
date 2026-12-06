"""Keeps out what the Meter reading schema refuses anyway, so that one bad meter does not hold up a whole file."""
import re
from collections.abc import Iterable

from reading_collector.head_end import Reading

METER_ID = re.compile(r"^M[0-9]{8}$")
UNITS = {"kWh", "kW", "V"}


def problem_of(reading: Reading) -> str | None:
    """Why a reading is refused, or None when it is fine."""
    if not METER_ID.match(reading.meter_id):
        return "meter id is not M and eight digits"
    if reading.value < 0:
        return "value is below zero"
    if reading.unit not in UNITS:
        return f"unit {reading.unit} is not known"
    return None


def split_valid(readings: Iterable[Reading]) -> tuple[list[Reading], list[tuple[Reading, str]]]:
    valid: list[Reading] = []
    rejected: list[tuple[Reading, str]] = []
    for reading in readings:
        problem = problem_of(reading)
        if problem is None:
            valid.append(reading)
        else:
            rejected.append((reading, problem))
    return valid, rejected
