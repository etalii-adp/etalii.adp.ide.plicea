"""What the commands print."""

from collections.abc import Iterable, Iterator, Sequence
from datetime import datetime, timedelta

from reading_collector.gaps import Gap, find_gaps
from reading_collector.readings import Window
from reading_collector.store import Run, Store

RUN_COLUMNS = ("Run", "Up to", "New", "Estimated", "Refused", "File")


def table(columns: Sequence[str], rows: Iterable[Sequence[object]]) -> Iterator[str]:
    """Columns as wide as what is in them, numbers to the right."""
    listed = [list(row) for row in rows]
    widths = [max(len(column), *(len(str(row[at])) for row in listed)) for at, column in enumerate(columns)]
    numbers = [bool(listed) and all(isinstance(row[at], int) for row in listed) for at in range(len(columns))]
    lines: list[Sequence[object]] = [columns, ["-" * width for width in widths], *listed]
    for line in lines:
        cells = [
            str(cell).rjust(width) if number else str(cell).ljust(width)
            for cell, width, number in zip(line, widths, numbers, strict=True)
        ]
        yield "  ".join(cells).rstrip()


def run_row(run: Run) -> tuple[object, ...]:
    return run.id, moment(run.window.until), run.collected, run.estimated, run.refused, run.file or "nothing new"


def moment(at: datetime) -> str:
    return f"{at:%Y-%m-%d %H:%M}"


def duration(length: timedelta) -> str:
    minutes = int(length.total_seconds()) // 60
    return f"{minutes // 60} h {minutes % 60:02} min"


def runs(store: Store, last: int) -> Iterator[str]:
    found = store.runs(last)
    if not found:
        yield "Nothing was collected yet."
        return
    yield from table(RUN_COLUMNS, [run_row(run) for run in reversed(found)])


def completeness(store: Store, window: Window) -> Iterator[str]:
    """How much of a window was measured, how much was estimated, and what is still missing."""
    expected = len(list(window.intervals()))
    meters = store.meters()
    if not meters or not expected:
        return
    gaps: list[Gap] = []
    measured = estimated = 0
    for meter in meters:
        readings = store.readings(meter, window)
        gaps += find_gaps(meter, readings.keys(), window)
        estimates = sum(reading.quality == "estimated" for reading in readings.values())
        estimated += estimates
        measured += len(readings) - estimates
    total = expected * len(meters)
    yield f"{len(meters)} meters from {moment(window.since)} to {moment(window.until)} UTC:"
    yield f"  measured   {measured / total:6.1%}"
    yield f"  estimated  {estimated / total:6.1%}"
    yield f"  missing    {(total - measured - estimated) / total:6.1%}"
    if gaps:
        yield ""
        yield "Still missing, the longest first:"
        longest = sorted(gaps, key=lambda gap: (-gap.length, gap.meter_id))[:10]
        yield from table(
            ("Meter", "From", "For"), [(gap.meter_id, moment(gap.since), duration(gap.length)) for gap in longest]
        )
