from datetime import UTC, datetime

from reading_collector.landing_zone import LandingZone


def test_one_file_per_interval(tmp_path, reading):
    written = LandingZone(tmp_path).write([reading], datetime(2026, 3, 1, 13, tzinfo=UTC))
    assert written.name == "readings-20260301T1300.csv"
    assert written.read_text().splitlines()[1] == "M00412877,2026-03-01T12:00:00+00:00,1.25,kWh,ok"


def test_no_partial_file_is_left(tmp_path, reading):
    LandingZone(tmp_path).write([reading], datetime(2026, 3, 1, 13, tzinfo=UTC))
    assert not list(tmp_path.glob("*.part"))
