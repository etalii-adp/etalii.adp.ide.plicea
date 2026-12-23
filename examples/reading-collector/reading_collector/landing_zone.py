"""The landing zone: the folder the Smart meter readings source watches."""

import csv
from collections.abc import Iterable, Sequence
from pathlib import Path

from reading_collector.readings import INTERVAL, Reading
from reading_collector.validation import Refused

READING_COLUMNS = ("meter_id", "read_at", "value", "unit", "interval_minutes", "quality")
REFUSED_COLUMNS = ("meter_id", "read_at", "value", "problem")


class LandingZone:
    def __init__(self, path: Path) -> None:
        self._path = path

    def write(self, name: str, readings: Iterable[Reading]) -> Path:
        minutes = INTERVAL.seconds // 60
        rows = [(r.meter_id, r.read_at.isoformat(), r.value, r.unit, minutes, r.quality) for r in readings]
        return self._write(self._path / f"{name}.csv", READING_COLUMNS, rows)

    def write_refused(self, name: str, refused: Iterable[Refused]) -> Path:
        rows = [(r.meter_id, r.read_at, r.value, r.problem) for r in refused]
        return self._write(self._path / "refused" / f"{name}.csv", REFUSED_COLUMNS, rows)

    def _write(self, target: Path, columns: Sequence[str], rows: Iterable[Sequence[object]]) -> Path:
        """Written under another name first, so that the source never picks up half a file."""
        target.parent.mkdir(parents=True, exist_ok=True)
        partial = target.with_suffix(".part")
        with partial.open("w", newline="", encoding="utf-8") as file:
            writer = csv.writer(file)
            writer.writerow(columns)
            writer.writerows(rows)
        return partial.replace(target)
