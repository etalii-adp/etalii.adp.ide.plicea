"""What the collector remembers from one run to the next, in a SQLite database."""

import sqlite3
from collections.abc import Iterable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Self

from reading_collector.readings import Reading, Window
from reading_collector.validation import Refused

SCHEMA = """
create table if not exists meter (meter_id text primary key);
create table if not exists reading (
    meter_id text not null,
    read_at text not null,
    value real not null,
    unit text not null,
    quality text not null,
    run integer not null references run (id),
    primary key (meter_id, read_at)
) without rowid;
create index if not exists reading_of_run on reading (run);
create table if not exists refused (
    meter_id text not null,
    read_at text not null,
    value text not null,
    problem text not null,
    run integer not null references run (id),
    primary key (meter_id, read_at, value, problem)
);
create table if not exists run (
    id integer primary key autoincrement,
    since text not null,
    until text not null,
    collected integer not null default 0,
    estimated integer not null default 0,
    refused integer not null default 0,
    file text
);
"""


@dataclass(frozen=True)
class Run:
    id: int
    window: Window
    collected: int = 0
    estimated: int = 0
    refused: int = 0
    file: str | None = None


class Store:
    def __init__(self, path: Path | None = None) -> None:
        """Opens the database, and makes it where there is none; without a path it is kept in memory."""
        if path:
            path.parent.mkdir(parents=True, exist_ok=True)
        self._db = sqlite3.connect(path or ":memory:", autocommit=True)
        self._db.executescript(SCHEMA)

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *exc: object) -> None:
        self._db.close()

    @contextmanager
    def run(self, window: Window) -> Iterator[int]:
        """Everything of one run is remembered, or nothing of it: a run that fails is as if it never was."""
        self._db.execute("begin immediate")
        try:
            row = self._db.execute(
                "insert into run (since, until) values (?, ?) returning id", (said(window.since), said(window.until))
            ).fetchone()
            yield int(row[0])
        except BaseException:
            self._db.execute("rollback")
            raise
        self._db.execute("commit")

    def finish(self, run: Run) -> None:
        self._db.execute(
            "update run set collected = ?, estimated = ?, refused = ?, file = ? where id = ?",
            (run.collected, run.estimated, run.refused, run.file, run.id),
        )

    def know_meters(self, meters: Iterable[str]) -> None:
        self._db.executemany("insert or ignore into meter values (?)", [(meter,) for meter in meters])

    def meters(self) -> list[str]:
        return [row[0] for row in self._db.execute("select meter_id from meter order by meter_id")]

    def keep(self, readings: Iterable[Reading], run: int) -> int:
        """Keeps what is new or changed, and says how many that were. An estimate never replaces a real reading."""
        before = self._db.total_changes
        self._db.executemany(
            """
            insert into reading (meter_id, read_at, value, unit, quality, run) values (?, ?, ?, ?, ?, ?)
            on conflict do update set value = excluded.value, unit = excluded.unit, quality = excluded.quality,
                run = excluded.run
            where (value, unit, quality) is not (excluded.value, excluded.unit, excluded.quality)
                and (quality = 'estimated' or excluded.quality = 'ok')
            """,
            [(r.meter_id, said(r.read_at), r.value, r.unit, r.quality, run) for r in readings],
        )
        return self._db.total_changes - before

    def refuse(self, refused: Iterable[Refused], run: int) -> list[Refused]:
        """Remembers what was refused, and gives back what was not refused before."""
        return [
            one
            for one in refused
            if self._db.execute(
                "insert or ignore into refused values (?, ?, ?, ?, ?)",
                (one.meter_id, one.read_at, one.value, one.problem, run),
            ).rowcount
        ]

    def readings(self, meter_id: str, window: Window) -> dict[datetime, Reading]:
        """The readings of a meter in a window, by the moment they start at."""
        rows = self._db.execute(
            """
            select meter_id, read_at, value, unit, quality from reading
            where meter_id = ? and read_at >= ? and read_at < ? order by read_at
            """,
            (meter_id, said(window.since), said(window.until)),
        )
        found = [as_reading(row) for row in rows]
        return {reading.read_at: reading for reading in found}

    def changed_in(self, run: int) -> list[Reading]:
        rows = self._db.execute(
            "select meter_id, read_at, value, unit, quality from reading where run = ? order by meter_id, read_at",
            (run,),
        )
        return [as_reading(row) for row in rows]

    def runs(self, last: int) -> list[Run]:
        """The last runs, the newest first."""
        rows = self._db.execute(
            "select id, since, until, collected, estimated, refused, file from run order by id desc limit ?", (last,)
        )
        return [
            Run(row[0], Window(datetime.fromisoformat(row[1]), datetime.fromisoformat(row[2])), *row[3:])
            for row in rows
        ]


def said(moment: datetime) -> str:
    """Always in UTC and always as long, so that the order of the texts is the order of the moments."""
    return moment.isoformat(timespec="seconds")


def as_reading(row: tuple[str, str, float, str, str]) -> Reading:
    meter_id, read_at, value, unit, quality = row
    return Reading.model_validate(
        {"meter_id": meter_id, "read_at": read_at, "value": value, "unit": unit, "quality": quality}
    )
