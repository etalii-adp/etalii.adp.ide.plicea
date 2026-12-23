"""A history of an area to forecast from: the weather of the days before, and the load it had, hour by hour.

The meters of the areas are not read here, so that the studio runs on any computer. What stands in for them is
simulated: a weather that wanders as the weather of the Netherlands does, and a load made of what the area holds. The
same area and the same seed give the same history.
"""

import zlib
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

import numpy as np

from atlas_load.area import SupplyArea
from atlas_load.calendar import DayKind, day_kind, local
from atlas_load.profiles import CHARGING, HOMES, INDUSTRY, LEVEL, SHOPS
from atlas_load.series import HOUR, HOURS_PER_DAY, HourlySeries, Values
from atlas_load.weather import Weather

# the end of the history that is simulated where none is named: a Tuesday in a cold January
UNTIL = datetime(2026, 1, 20, tzinfo=UTC)
# the hours the weather is known ahead, as a forecast of the weather gives them
WEATHER_AHEAD = 7 * HOURS_PER_DAY

HOME_MW = 0.00034
HEAT_PUMP_MW_PER_DEGREE = 0.00011
COOLING_MW_PER_HOME = 0.00002
CAR_MW = 0.00031
LATITUDE = np.radians(52.1)


@dataclass(frozen=True)
class History:
    """What is known of an area: its load up to now, and the weather up to now and a week ahead."""

    area: SupplyArea
    load: HourlySeries
    weather: Weather

    @property
    def now(self) -> datetime:
        return self.load.end

    def until(self, time: datetime) -> "History":
        """What was known at an earlier time, with the weather that came after it."""
        return History(self.area, self.load.between(self.load.start, time), self.weather)


def history_of(area: SupplyArea, *, days: int = 365, until: datetime = UNTIL, seed: int = 1) -> History:
    """The simulated history of an area: `days` of load up to a time, and the weather to a week after it."""
    if days < 14:
        raise ValueError(f"A history of {days} days is too short to forecast from: it takes two weeks.")
    start = until - timedelta(days=days)
    hours = days * HOURS_PER_DAY
    # the areas lie side by side, so they have one weather; what their people do differs
    weather = simulated_weather(start, hours + WEATHER_AHEAD, np.random.default_rng(seed))
    people = np.random.default_rng([seed, zlib.crc32(area.id.encode())])
    load = simulated_load(area, weather, people)
    return History(area, load.between(start, until), weather)


def simulated_weather(start: datetime, hours: int, chance: np.random.Generator) -> Weather:
    """A weather of so many hours: the seasons and the days, with fronts and clouds that pass over days."""
    times = [start + at * HOUR for at in range(hours)]
    day_of_year = np.array([time.timetuple().tm_yday + time.hour / 24 for time in times])
    hour = np.array([time.hour + 0.5 for time in times])
    season = np.cos(2 * np.pi * (day_of_year - 200) / 365.25)
    fronts = wandering(hours, 72, chance) * 3.2
    clouds = np.clip(0.55 + 0.3 * wandering(hours, 14, chance), 0.05, 1.0)
    sun = clear_sky(day_of_year, hour) * (1 - 0.75 * clouds**2)
    of_the_day = np.cos(2 * np.pi * (hour - 14.5) / 24) * (1.6 + 1.6 * (1 - clouds) + 0.8 * season)
    temperature = 10.6 + 7.4 * season + fronts + of_the_day
    return Weather(HourlySeries(start, temperature), HourlySeries(start, sun))


def clear_sky(day_of_year: Values, hour: Values) -> Values:
    """The sun on a flat square metre (W/m2) under a clear sky, by the height it stands at."""
    tilt = np.radians(23.45) * np.sin(2 * np.pi * (day_of_year - 81) / 365.25)
    turned = np.radians(15 * (hour - 11.7))
    height = np.sin(LATITUDE) * np.sin(tilt) + np.cos(LATITUDE) * np.cos(tilt) * np.cos(turned)
    up = np.maximum(height, 0)
    return np.asarray(1080 * up**1.15, dtype=np.float64)


def wandering(hours: int, memory: float, chance: np.random.Generator) -> Values:
    """A value that wanders around 0 with a spread of 1, and forgets where it was in `memory` hours."""
    keeps = np.exp(-1 / memory)
    steps = chance.normal(0, np.sqrt(1 - keeps**2), hours)
    values = np.empty(hours)
    at = chance.normal()
    for i, step in enumerate(steps):
        at = keeps * at + step
        values[i] = at
    return values


def simulated_load(area: SupplyArea, weather: Weather, chance: np.random.Generator) -> HourlySeries:
    """The load of an area in a weather (MW): what each sort of use takes, less what its panels bring."""
    times = [local(time) for time in weather.temperature.times()]
    kinds = [day_kind(time.date()) for time in times]
    hour = [time.hour for time in times]

    def shaped(use: str, profiles: dict[DayKind, Values]) -> Values:
        return np.array([profiles[kind][at] * LEVEL[use][kind] for kind, at in zip(kinds, hour, strict=True)])

    # people light and heat more in the dark half of the year
    dark = 1 + 0.12 * np.cos(2 * np.pi * (np.array([time.timetuple().tm_yday for time in times]) - 5) / 365.25)
    use = area.homes * HOME_MW * shaped("homes", HOMES) * dark
    use += area.shops_mw * 0.62 * shaped("shops", SHOPS)
    use += area.industry_mw * 0.78 * shaped("industry", INDUSTRY)
    use += area.cars * CAR_MW * shaped("charging", CHARGING)
    use += area.heat_pumps * HEAT_PUMP_MW_PER_DEGREE * weather.heating
    use += area.homes * COOLING_MW_PER_HOME * weather.cooling
    # what people do differs from day to day, and a little from hour to hour
    use *= 1 + 0.025 * wandering(len(use), 30, chance) + chance.normal(0, 0.008, len(use))
    return HourlySeries(weather.start, use - area.solar_mw * 0.86 * weather.solar)
