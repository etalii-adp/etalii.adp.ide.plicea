"""The program as a person runs it: what it prints, and what it ends with."""

from pathlib import Path

import numpy as np
import pytest
from atlas_forecast_cli.commands import OK, OVER, REFUSED, main
from atlas_forecast_cli.report import bars, table


def test_lists_the_areas(capsys: pytest.CaptureFixture[str]) -> None:
    assert main(["areas"]) == OK
    out = capsys.readouterr().out
    assert "meadow-park" in out
    assert len(out.splitlines()) == 6


def test_forecasts_an_area_and_ends_by_whether_it_fits(capsys: pytest.CaptureFixture[str]) -> None:
    assert main(["forecast", "old-town", "--hours", "24", "--model", "similar-days"]) == OK
    assert "It fits" in capsys.readouterr().out
    assert main(["forecast", "meadow-park", "--hours", "72"]) == OVER
    assert "Over the 18.5 MW it carries" in capsys.readouterr().out
    assert main(["forecast", "meadow-park", "--hours", "72", "--flexible", "80"]) == OK
    assert "of charging waits. It fits" in capsys.readouterr().out


def test_forecasts_from_a_load_of_your_own(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    file = tmp_path / "load.csv"
    assert main(["export", "harbour-east", str(file), "--days", "60"]) == OK
    assert main(["forecast", "harbour-east", "--load", str(file), "--hours", "24", "--model", "last-week"]) == OK
    assert "Harbour East, 24 hours from Tuesday 20 January 2026" in capsys.readouterr().out
    file.write_text(file.read_text().rsplit("\n", 2)[0])
    assert main(["forecast", "harbour-east", "--load", str(file)]) == REFUSED
    assert "no whole days" in capsys.readouterr().err


def test_scores_the_models_the_best_first(capsys: pytest.CaptureFixture[str]) -> None:
    assert main(["backtest", "meadow-park", "--forecasts", "4", "--hours", "24"]) == OK
    models = capsys.readouterr().out.splitlines()[4:]
    assert len(models) == 4
    assert models[-1].startswith("Last week")


@pytest.mark.parametrize("words", [["forecast", "atlantis"], ["forecast", "old-town", "--hours", "400"]])
def test_refuses_in_words(words: list[str], capsys: pytest.CaptureFixture[str]) -> None:
    assert main(words) == REFUSED
    assert capsys.readouterr().err.strip()


def test_draws_a_table_and_bars() -> None:
    assert table(["a", "long"], [["one", "2"]]).splitlines() == ["a    long", "---  ----", "one     2"]
    assert bars(np.array([-3.0, 0.1, 5.0, 10.0]), 10) == "▁▁▄█"
