"""What a reading is, and the stretches of time it is measured in."""

from collections.abc import Iterator
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Annotated, Literal

from pydantic import AfterValidator, AwareDatetime, BaseModel, ConfigDict, Field

INTERVAL = timedelta(minutes=15)

type Quality = Literal["ok", "estimated"]


def in_utc(moment: datetime) -> datetime:
    return moment.astimezone(UTC)


class Reading(BaseModel):
    """What one meter measured in the interval that starts at read_at."""

    model_config = ConfigDict(frozen=True)

    meter_id: str = Field(pattern=r"^M[0-9]{8}$")
    read_at: Annotated[AwareDatetime, AfterValidator(in_utc)]
    value: float = Field(ge=0, allow_inf_nan=False)
    unit: Literal["kWh", "kW", "V"] = "kWh"
    quality: Quality = "ok"


@dataclass(frozen=True)
class Window:
    """From since up to, and not including, until."""

    since: datetime
    until: datetime

    def __post_init__(self) -> None:
        if self.since > self.until:
            raise ValueError("a window cannot end before it starts")

    def intervals(self) -> Iterator[datetime]:
        moment = start_of_interval(self.since)
        if moment < self.since:
            moment += INTERVAL
        while moment < self.until:
            yield moment
            moment += INTERVAL


def start_of_interval(moment: datetime) -> datetime:
    """The start of the interval a moment falls in."""
    moment = in_utc(moment)
    return moment.replace(minute=moment.minute - moment.minute % 15, second=0, microsecond=0)
