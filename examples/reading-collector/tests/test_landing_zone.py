from pathlib import Path

from reading_collector.landing_zone import LandingZone
from reading_collector.validation import Refused

from .conftest import reading


def test_a_file_has_the_columns_of_the_meter_reading_schema(tmp_path: Path) -> None:
    written = LandingZone(tmp_path / "landing").write("readings-1", [reading(value=1.25)])
    assert written.read_text().splitlines() == [
        "meter_id,read_at,value,unit,interval_minutes,quality",
        "M00412877,2026-03-01T12:00:00+00:00,1.25,kWh,15,ok",
    ]


def test_no_partial_file_is_left(tmp_path: Path) -> None:
    LandingZone(tmp_path).write("readings-1", [reading()])
    assert [file.name for file in tmp_path.iterdir()] == ["readings-1.csv"]


def test_what_is_refused_is_kept_apart_with_its_reason(tmp_path: Path) -> None:
    written = LandingZone(tmp_path).write_refused("readings-1", [Refused("X1", "yesterday", "-1", "the meter id")])
    assert written.parent.name == "refused"
    assert written.read_text().splitlines()[1] == "X1,yesterday,-1,the meter id"
