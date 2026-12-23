"""The commands of the program: what each is given, and what it prints. It ends with 0, with 1 where a forecast is over
capacity, and with 2 where it was asked something that cannot be."""

import argparse
import sys
from collections.abc import Sequence
from pathlib import Path

from atlas_load import AREAS, MODELS, History, area_of, backtest, forecast, history_of, plan_charging
from atlas_load.series import read_csv, write_csv

from atlas_forecast_cli.report import areas_table, day_table, scores_table, verdict

OK, OVER, REFUSED = 0, 1, 2


def arguments() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="atlas-forecast", description="Forecasts the load of a supply area.")
    commands = parser.add_subparsers(dest="command", required=True, metavar="command")

    commands.add_parser("areas", help="list the supply areas").set_defaults(run=areas)

    one = commands.add_parser("forecast", help="forecast the hours to come of an area")
    one.add_argument("area", help="the id of the area, as areas lists it")
    one.add_argument("--hours", type=int, default=48, help="how many hours ahead, up to 168 (default: 48)")
    one.add_argument("--model", choices=MODELS, default="blend", help="what forecasts (default: blend)")
    one.add_argument("--flexible", type=int, default=0, metavar="PERCENT", help="how much of the charging can wait")
    one.add_argument("--load", type=Path, metavar="CSV", help="a load of your own, a line for each hour")
    one.set_defaults(run=forecast_area)

    other = commands.add_parser("backtest", help="say how far each model was off lately")
    other.add_argument("area", help="the id of the area")
    other.add_argument("--hours", type=int, default=48, help="how many hours ahead each forecast is (default: 48)")
    other.add_argument("--forecasts", type=int, default=14, help="how many days are forecast from (default: 14)")
    other.set_defaults(run=backtest_area)

    export = commands.add_parser("export", help="write the load of the last days to a CSV file")
    export.add_argument("area", help="the id of the area")
    export.add_argument("file", type=Path, help="the file to write")
    export.add_argument("--days", type=int, default=90, help="how many days (default: 90)")
    export.set_defaults(run=export_area)
    return parser


def areas(_: argparse.Namespace) -> int:
    print(areas_table(AREAS))
    return OK


def forecast_area(given: argparse.Namespace) -> int:
    history = _history(given.area, given.load)
    result = forecast(history, hours=given.hours, model=given.model)
    plan = plan_charging(history.area, result.expected, flexible=given.flexible / 100)
    print(
        f"{history.area.name}, {given.hours} hours from {history.now:%A %d %B %Y %H:%M} UTC, by {result.model.lower()}"
    )
    print()
    print(day_table(result, plan))
    print()
    print(verdict(plan))
    return OVER if plan.over_after else OK


def backtest_area(given: argparse.Namespace) -> int:
    history = history_of(area_of(given.area))
    scores = [backtest(history, make, hours=given.hours, forecasts=given.forecasts) for make in MODELS.values()]
    print(f"{history.area.name}: {given.forecasts} forecasts of {given.hours} hours, one from each of the last days")
    print()
    print(scores_table(scores))
    return OK


def export_area(given: argparse.Namespace) -> int:
    history = history_of(area_of(given.area), days=given.days)
    given.file.write_text(write_csv(history.load, "load_mw"), encoding="utf-8")
    print(f"Wrote {len(history.load)} hours of {history.area.name} to {given.file}.")
    return OK


def _history(area: str, load: Path | None) -> History:
    """The history of an area, with the load of a file in the place of its own where one is given."""
    if load is None:
        return history_of(area_of(area))
    own = read_csv(load.read_text(encoding="utf-8"))
    days, rest = divmod(len(own), 24)
    if rest:
        raise ValueError(f"{load} holds {len(own)} hours, which are no whole days.")
    simulated = history_of(area_of(area), days=days, until=own.end)
    return History(simulated.area, own, simulated.weather)


def main(words: Sequence[str] | None = None) -> int:
    given = arguments().parse_args(words)
    try:
        code: int = given.run(given)
    except (KeyError, ValueError, OSError) as error:
        print(error.args[0] if isinstance(error, KeyError) else error, file=sys.stderr)
        return REFUSED
    return code
