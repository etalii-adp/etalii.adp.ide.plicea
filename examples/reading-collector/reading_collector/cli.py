"""The commands of the collector."""

import argparse
import logging
import secrets
import sys
import time
from collections.abc import Sequence
from datetime import UTC, datetime, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory

from pydantic import ValidationError

from reading_collector import report
from reading_collector.collector import Collector
from reading_collector.head_end import HeadEndClient, HeadEndError
from reading_collector.landing_zone import LandingZone
from reading_collector.readings import Window, start_of_interval
from reading_collector.settings import Settings, StoreSettings
from reading_collector.simulator.meters import SimulatedMeters
from reading_collector.simulator.server import HeadEndServer, running
from reading_collector.store import Store


def now() -> datetime:
    return datetime.now(UTC)


def above_zero(said: str) -> int:
    number = int(said)
    if number < 1:
        raise argparse.ArgumentTypeError("it has to be 1 or more")
    return number


def parser() -> argparse.ArgumentParser:
    made = argparse.ArgumentParser(prog="reading-collector", description="Collects the readings of smart meters.")
    made.add_argument("--verbose", action="store_true", help="say what happens in between")
    commands = made.add_subparsers(dest="command", metavar="command")

    demo = commands.add_parser("demo", help="collect a day from a simulated head-end system (the default)")
    demo.add_argument("--hours", type=above_zero, default=24, help="how many hours, one run each (24)")
    demo.add_argument("--meters", type=above_zero, default=40, help="how many meters (40)")
    demo.add_argument("--output", type=Path, default=Path("collected/demo"), help="where the files go")

    commands.add_parser("collect", help="collect once from the head-end system")

    watch = commands.add_parser("watch", help="collect again and again, until it is stopped")
    watch.add_argument("--every", type=above_zero, default=15, metavar="MINUTES", help="minutes between runs (15)")

    status = commands.add_parser("status", help="show the last runs and what is still missing")
    status.add_argument("--runs", type=above_zero, default=10, help="how many runs (10)")

    head_end = commands.add_parser("head-end", help="run a simulated head-end system to collect from")
    head_end.add_argument("--port", type=int, default=8090, help="the port it listens on (8090)")
    head_end.add_argument("--meters", type=above_zero, default=40, help="how many meters (40)")
    return made


def main(arguments: Sequence[str] | None = None) -> int:
    said = list(sys.argv[1:] if arguments is None else arguments)
    options = parser().parse_args(said)
    if options.command is None:
        options = parser().parse_args([*said, "demo"])
    logging.basicConfig(level=logging.WARNING, format="%(levelname)s %(name)s: %(message)s")
    logging.getLogger("reading_collector").setLevel(logging.DEBUG if options.verbose else logging.INFO)
    try:
        match options.command:
            case "demo":
                demonstrate(options.hours, options.meters, options.output)
            case "collect":
                collect(every=None)
            case "watch":
                collect(every=timedelta(minutes=options.every))
            case "status":
                show_status(options.runs)
            case "head-end":
                serve(options.port, options.meters)
    except KeyboardInterrupt:
        print("Stopped.")
    except ValidationError as error:
        for problem in error.errors():
            name = "_".join(str(part) for part in problem["loc"]).upper()
            print(f"COLLECTOR_{name}: {problem['msg']}", file=sys.stderr)
        return 2
    except (HeadEndError, OSError) as error:
        print(error, file=sys.stderr)
        return 1
    return 0


def demonstrate(hours: int, meters: int, output: Path) -> None:
    """Lets a day go by, an hour at a time, on a clock of its own."""
    until = start_of_interval(now()).replace(minute=0)
    clock = [until - timedelta(hours=hours)]
    start = clock[0]
    server = HeadEndServer(0, secrets.token_hex(16), SimulatedMeters(meters), lambda: clock[0])
    landing = output / "landing"
    # remembered for this demonstration only, so that every one of them starts from nothing
    with (
        TemporaryDirectory() as scratch,
        running(server),
        HeadEndClient(server.url, server.token, wait=lambda seconds: None) as head_end,
        Store(Path(scratch) / "readings.db") as store,
    ):
        collector = Collector(head_end, store, LandingZone(landing), lambda: clock[0])
        print(f"A simulated head-end system with {meters} meters, collected {hours} times, once an hour.\n")
        for _ in range(hours):
            clock[0] += timedelta(hours=1)
            collector.collect()
        print("\n".join(report.runs(store, hours)))
        print()
        print("\n".join(report.completeness(store, Window(start, until))))
    print(f"\nThe files are in {landing}.")


def collect(every: timedelta | None) -> None:
    settings = Settings()
    with (
        HeadEndClient(settings.head_end_url, settings.head_end_token.get_secret_value()) as head_end,
        Store(settings.database) as store,
    ):
        collector = Collector(
            head_end,
            store,
            LandingZone(settings.landing_path),
            now,
            timedelta(hours=settings.lookback_hours),
            timedelta(hours=settings.longest_estimate_hours),
        )
        while True:
            try:
                run = collector.collect()
                file = f", in {run.file}" if run.file else ""
                print(f"{run.collected} new, {run.estimated} estimated, {run.refused} refused{file}", flush=True)
            except HeadEndError as error:
                # watching goes on: the next run looks back to where the last good one ended
                if every is None:
                    raise
                print(error, file=sys.stderr, flush=True)
            if every is None:
                return
            time.sleep(every.total_seconds())


def show_status(last: int) -> None:
    with Store(StoreSettings().database) as store:
        print("\n".join(report.runs(store, last)))
        newest = store.runs(1)
        if newest:
            until = newest[0].window.until
            print()
            print("\n".join(report.completeness(store, Window(until - timedelta(hours=24), until))))


def serve(port: int, meters: int) -> None:
    token = secrets.token_hex(16)
    with HeadEndServer(port, token, SimulatedMeters(meters), now) as server:
        print("A simulated head-end system is running. Collect from it with these settings:\n")
        print(f"COLLECTOR_HEAD_END_URL={server.url}\nCOLLECTOR_HEAD_END_TOKEN={token}", flush=True)
        server.serve_forever()
