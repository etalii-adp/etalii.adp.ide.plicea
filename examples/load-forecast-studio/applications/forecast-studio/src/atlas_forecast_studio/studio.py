"""What the pages show, worked out once: a forecast takes a second, and a person goes back and forth between pages."""

from collections.abc import Mapping
from dataclasses import dataclass
from functools import lru_cache

from atlas_load import (
    AREAS,
    MODELS,
    CapacityPlan,
    Forecast,
    History,
    Score,
    SupplyArea,
    area_of,
    backtest,
    forecast,
    history_of,
    plan_charging,
)
from atlas_load.calendar import local

HOURS = (24, 48, 96, 168)
FLEXIBLE = (0, 20, 40, 60, 80, 100)


class BadChoice(ValueError):
    """A choice in the address of a page that is none of those the page offers."""


@dataclass(frozen=True)
class Choice:
    """What a person chose for an area: how far ahead, by which model, and how much of the charging can wait."""

    hours: int = 48
    model: str = "blend"
    flexible: int = 0

    @staticmethod
    def of(words: Mapping[str, str]) -> "Choice":
        """The choice in the address of a page; what is not in it is as it was."""
        usual = Choice()
        choice = Choice(
            hours=_number(words, "hours", usual.hours),
            model=words.get("model", usual.model),
            flexible=_number(words, "flexible", usual.flexible),
        )
        if choice.hours not in HOURS:
            raise BadChoice(f"{choice.hours} hours is none of {', '.join(map(str, HOURS))}.")
        if choice.model not in MODELS:
            raise BadChoice(f"There is no model {choice.model}: there are {', '.join(MODELS)}.")
        if not 0 <= choice.flexible <= 100:
            raise BadChoice(f"{choice.flexible} % of the charging is not between 0 and 100 %.")
        return choice


@dataclass(frozen=True)
class Outlook:
    """An area with its forecast, and the plan made of it."""

    area: SupplyArea
    history: History
    forecast: Forecast
    plan: CapacityPlan

    @property
    def over(self) -> bool:
        return bool(self.plan.over_after)

    @property
    def tight(self) -> bool:
        """It fits, though with less than a tenth of the capacity left, or only just within the band."""
        return not self.over and self.plan.headroom < 0.1 * self.plan.capacity

    @property
    def status(self) -> str:
        """One word for a mark: over, tight or fits."""
        return "over" if self.over else "tight" if self.tight else "fits"

    @property
    def said(self) -> str:
        """The status in a sentence."""
        if self.over:
            count = len(self.plan.over_after)
            first = local(self.plan.over_after[0])
            return f"Over capacity for {count} hour{'' if count == 1 else 's'}, first at {first:%A %H:%M}"
        return f"{self.plan.headroom:.1f} MW left at the highest hour"

    @property
    def highest(self) -> float:
        return float(self.plan.after.values.max())

    @property
    def highest_at(self) -> str:
        return f"{local(self.plan.after.time_at(int(self.plan.after.values.argmax()))):%A %H:%M}"


@lru_cache(maxsize=32)
def history(area: str) -> History:
    return history_of(area_of(area))


@lru_cache(maxsize=128)
def forecast_of(area: str, hours: int, model: str) -> Forecast:
    return forecast(history(area), hours=hours, model=model)


@lru_cache(maxsize=32)
def scores_of(area: str) -> tuple[Score, ...]:
    """How far each model was off in an area, the best first."""
    return tuple(sorted((backtest(history(area), make) for make in MODELS.values()), key=lambda one: one.mean_off))


def outlook(area: str, choice: Choice) -> Outlook:
    expected = forecast_of(area, choice.hours, choice.model)
    plan = plan_charging(area_of(area), expected.expected, flexible=choice.flexible / 100)
    return Outlook(area_of(area), history(area), expected, plan)


def overview() -> list[Outlook]:
    """Every area with its next two days, the one with the least left first."""
    all_of_them = [outlook(area.id, Choice()) for area in AREAS]
    return sorted(all_of_them, key=lambda one: one.plan.headroom / one.plan.capacity)


def _number(words: Mapping[str, str], name: str, usual: int) -> int:
    try:
        return int(words.get(name, usual))
    except ValueError:
        raise BadChoice(f"The {name} {words[name]!r} is no whole number.") from None
