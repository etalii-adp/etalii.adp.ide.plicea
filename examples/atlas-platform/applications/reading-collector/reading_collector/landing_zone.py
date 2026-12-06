"""The landing zone: the folder the Smart meter readings source watches."""
import csv
from datetime import datetime
from pathlib import Path

from reading_collector.head_end import Reading


class LandingZone:
    def __init__(self, path: Path) -> None:
        self._path = path

    def write(self, readings: list[Reading], until: datetime) -> Path:
        """One file per interval, written under another name first, so that the source never picks up half a file."""
        target = self._path / f"readings-{until:%Y%m%dT%H%M}.csv"
        partial = target.with_suffix(".part")
        with partial.open("w", newline="") as file:
            writer = csv.writer(file)
            writer.writerow(["meter_id", "read_at", "value", "unit", "quality"])
            for r in readings:
                writer.writerow([r.meter_id, r.read_at.isoformat(), r.value, r.unit, r.quality])
        return partial.rename(target)

    def write_rejected(self, rejected: list[tuple[Reading, str]], until: datetime) -> Path:
        target = self._path / "rejected" / f"readings-{until:%Y%m%dT%H%M}.csv"
        target.parent.mkdir(exist_ok=True)
        with target.open("w", newline="") as file:
            writer = csv.writer(file)
            writer.writerow(["meter_id", "read_at", "value", "problem"])
            writer.writerows([r.meter_id, r.read_at.isoformat(), r.value, problem] for r, problem in rejected)
        return target
