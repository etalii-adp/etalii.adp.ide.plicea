from pathlib import Path

import pytest

from reading_collector.cli import main


@pytest.fixture(autouse=True)
def elsewhere(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """In an empty folder, without the settings of who runs the tests."""
    monkeypatch.chdir(tmp_path)
    for name in ("HEAD_END_URL", "HEAD_END_TOKEN", "DATABASE", "LANDING_PATH"):
        monkeypatch.delenv(f"COLLECTOR_{name}", raising=False)


def test_the_demonstration_collects_hour_by_hour(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    assert main(["demo", "--hours", "3", "--meters", "4"]) == 0
    said = capsys.readouterr().out
    assert "4 meters, collected 3 times" in said
    assert "measured" in said
    assert len(list((tmp_path / "collected/demo/landing").glob("*.csv"))) == 3


def test_a_missing_setting_is_named(capsys: pytest.CaptureFixture[str]) -> None:
    assert main(["collect"]) == 2
    assert "COLLECTOR_HEAD_END_URL: Field required" in capsys.readouterr().err


def test_a_head_end_that_is_not_there_is_said(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setattr("reading_collector.head_end.ATTEMPTS", 1)
    monkeypatch.setenv("COLLECTOR_HEAD_END_URL", "http://127.0.0.1:1/")
    monkeypatch.setenv("COLLECTOR_HEAD_END_TOKEN", "secret")
    assert main(["collect"]) == 1
    assert "cannot be reached" in capsys.readouterr().err


def test_the_status_of_nothing(capsys: pytest.CaptureFixture[str]) -> None:
    assert main(["status"]) == 0
    assert "Nothing was collected yet." in capsys.readouterr().out
