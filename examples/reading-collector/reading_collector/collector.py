"""One run of the collector: ask, check, remember, estimate, and hand over what is new."""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, timedelta

from reading_collector.gaps import estimate_all, find_gaps
from reading_collector.head_end import HeadEndClient
from reading_collector.landing_zone import LandingZone
from reading_collector.readings import INTERVAL, Window, start_of_interval
from reading_collector.store import Run, Store
from reading_collector.validation import split_valid

FIRST_RUN = timedelta(hours=24)


@dataclass(frozen=True)
class Collector:
    head_end: HeadEndClient
    store: Store
    landing: LandingZone
    clock: Callable[[], datetime]
    lookback: timedelta = timedelta(hours=6)
    longest_estimate: timedelta = timedelta(hours=2)

    def next_window(self) -> Window:
        """From a while before the last run ended, for what came late, up to the last interval that is over."""
        until = start_of_interval(self.clock())
        last = self.store.runs(1)
        since = last[0].window.until - self.lookback if last else until - FIRST_RUN
        return Window(min(since, until), until)

    def collect(self) -> Run:
        window = self.next_window()
        # asked before anything is remembered, so that the database is not held while the head-end system answers
        meters = self.head_end.meters()
        valid, refused = split_valid(self.head_end.readings(window), self.clock())
        with self.store.run(window) as number:
            self.store.know_meters(meters)
            collected = self.store.keep(valid, number)
            estimated = self._estimate(window, number)
            newly_refused = self.store.refuse(refused, number)
            name = f"readings-{window.until:%Y%m%dT%H%M}-{number:06}"
            if newly_refused:
                self.landing.write_refused(name, newly_refused)
            changed = self.store.changed_in(number)
            # the last thing that can fail: were it to fail after the file is there, the next run delivers it again
            file = self.landing.write(name, changed).name if changed else None
            run = Run(number, window, collected, estimated, len(newly_refused), file)
            self.store.finish(run)
        return run

    def _estimate(self, window: Window, run: int) -> int:
        """Fills the short gaps of every meter. The interval before the window is read too: a gap may start with it."""
        estimated = 0
        around = Window(window.since - INTERVAL, window.until)
        for meter in self.store.meters():
            readings = self.store.readings(meter, around)
            gaps = find_gaps(meter, readings.keys(), window)
            estimated += self.store.keep(estimate_all(gaps, readings, self.longest_estimate), run)
        return estimated
