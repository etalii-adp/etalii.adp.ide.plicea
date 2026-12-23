from pathlib import Path

import pytest

from reading_collector.readings import INTERVAL, Reading, Window
from reading_collector.store import Store

from .conftest import METER, NOON, reading

WINDOW = Window(NOON, NOON + INTERVAL * 4)


def kept(store: Store, *readings: Reading) -> int:
    with store.run(WINDOW) as run:
        return store.keep(readings, run)


def test_the_same_reading_is_new_only_once() -> None:
    with Store() as store:
        assert kept(store, reading()) == 1
        assert kept(store, reading()) == 0
        assert kept(store, reading(value=2.0)) == 1
        assert store.readings(METER, WINDOW) == {NOON: reading(value=2.0)}


def test_a_real_reading_replaces_an_estimate_and_never_the_other_way() -> None:
    estimate = reading(value=1.5).model_copy(update={"quality": "estimated"})
    with Store() as store:
        assert kept(store, estimate) == 1
        assert kept(store, reading()) == 1
        assert kept(store, estimate) == 0
        assert store.readings(METER, WINDOW)[NOON].quality == "ok"


def test_nothing_of_a_run_that_fails_is_remembered() -> None:
    with Store() as store:
        with pytest.raises(RuntimeError), store.run(WINDOW) as run:
            store.keep([reading()], run)
            raise RuntimeError("the disk is full")
        assert store.runs(1) == []
        assert store.readings(METER, WINDOW) == {}


def test_what_was_collected_is_there_after_it_is_opened_again(tmp_path: Path) -> None:
    path = tmp_path / "new" / "readings.db"
    with Store(path) as store:
        kept(store, reading())
    with Store(path) as store:
        assert store.readings(METER, WINDOW) == {NOON: reading()}
        assert store.runs(1)[0].window == WINDOW
