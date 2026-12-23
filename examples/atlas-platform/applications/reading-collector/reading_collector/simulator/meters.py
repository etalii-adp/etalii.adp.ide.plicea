"""Made-up meters: what they measure, and what goes wrong with them.

Everything follows from the seed, the meter and the moment, so nothing has to be kept and every run is the same.
"""

import math
import random
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import datetime, timedelta

from reading_collector.readings import INTERVAL, Window

type Item = dict[str, object]


@dataclass(frozen=True)
class SimulatedMeters:
    count: int = 40
    seed: int = 7
    faults: bool = True

    def ids(self) -> list[str]:
        return [f"M{412_000 + 37 * number:08}" for number in range(self.count)]

    def delivered(self, window: Window, now: datetime) -> Iterator[Item]:
        """What the meters measured in a window, as far as it had arrived by now."""
        for meter in self.ids():
            for moment in window.intervals():
                item = self._item(meter, moment)
                if item and moment + INTERVAL + self._delay(meter, moment) <= now:
                    yield item

    def _chance(self, *about: object) -> random.Random:
        return random.Random(f"{self.seed}:{':'.join(str(part) for part in about)}")

    def _item(self, meter: str, moment: datetime) -> Item | None:
        if self.faults and self._is_silent(meter, moment):
            return None
        chance = self._chance(meter, moment)
        value: object = round(self._load(meter, moment) * chance.uniform(0.8, 1.2), 3)
        if self.faults and chance.random() < 0.002:
            value = chance.choice([-1.0, 999.9, "overflow"])
        return {"meter_id": meter, "read_at": moment.isoformat(), "value": value, "unit": "kWh", "quality": "ok"}

    def _load(self, meter: str, moment: datetime) -> float:
        """A household: little at night, a rise in the morning and the most in the evening."""
        hour = moment.hour + moment.minute / 60
        morning, evening = math.exp(-((hour - 7.5) ** 2) / 3), math.exp(-((hour - 19) ** 2) / 8)
        return self._chance(meter).uniform(0.6, 1.8) * (0.05 + 0.12 * morning + 0.25 * evening)

    def _is_silent(self, meter: str, moment: datetime) -> bool:
        """On some days a meter delivers nothing for a while: mostly a short one, now and then hours."""
        chance = self._chance(meter, moment.date())
        if chance.random() >= 0.25:
            return False
        first = chance.randrange(96)
        length = chance.choice([1, 2, 3, 4, 6, 24])
        return first <= (moment.hour * 60 + moment.minute) // 15 < first + length

    def _delay(self, meter: str, moment: datetime) -> timedelta:
        """Most arrive at once, and some only hours later."""
        chance = self._chance("delay", meter, moment)
        return timedelta(hours=chance.randint(1, 5)) if self.faults and chance.random() < 0.02 else timedelta()
