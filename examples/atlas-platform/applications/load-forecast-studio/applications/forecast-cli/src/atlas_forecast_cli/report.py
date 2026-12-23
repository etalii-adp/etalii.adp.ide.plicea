"""What the program prints: tables in plain text, with the day drawn as a line of bars."""

from collections.abc import Iterable, Sequence

import numpy as np
from atlas_load import CapacityPlan, Forecast, Score, SupplyArea
from atlas_load.calendar import local
from atlas_load.series import HOURS_PER_DAY, Values

BARS = "▁▂▃▄▅▆▇█"


def table(heads: Sequence[str], rows: Iterable[Sequence[str]]) -> str:
    """Rows under their heads, the first column to the left and the others to the right."""
    lines = [list(heads), *map(list, rows)]
    widths = [max(len(line[at]) for line in lines) for at in range(len(heads))]
    lines.insert(1, ["-" * width for width in widths])
    return "\n".join(
        "  ".join(
            cell.ljust(width) if at == 0 else cell.rjust(width)
            for at, (cell, width) in enumerate(zip(line, widths, strict=True))
        ).rstrip()
        for line in lines
    )


def bars(values: Values, highest: float) -> str:
    """Values as a line of bars, a full one for the highest; what is fed back is an empty one."""
    steps = np.clip(np.ceil(values / highest * len(BARS)) - 1, 0, len(BARS) - 1).astype(int)
    return "".join(BARS[step] for step in steps)


def areas_table(areas: Iterable[SupplyArea]) -> str:
    return table(
        ["Area", "Name", "Homes", "Heat pumps", "Cars", "Solar MW", "Capacity MW"],
        (
            [
                area.id,
                area.name,
                f"{area.homes:,}",
                f"{area.heat_pumps:,}",
                f"{area.cars:,}",
                f"{area.solar_mw:.1f}",
                f"{area.capacity_mw:.1f}",
            ]
            for area in areas
        ),
    )


def day_table(forecast: Forecast, plan: CapacityPlan) -> str:
    """A line for each 24 hours of a forecast: its highest hour with the band, and the hours as bars."""
    after = plan.after
    rows = []
    for at in range(0, len(forecast), HOURS_PER_DAY):
        hours = slice(at, at + HOURS_PER_DAY)
        top = at + int(np.argmax(after.values[hours]))
        rows.append(
            [
                f"{local(after.time_at(at)):%a %d %b}",
                f"{after.values[top]:.1f}",
                f"{forecast.low.values[top]:.1f} to {forecast.high.values[top]:.1f}",
                f"{local(after.time_at(top)):%H:%M}",
                f"{after.values[hours].min():.1f}",
                bars(after.values[hours], max(plan.capacity, float(after.values.max()))),
            ]
        )
    return table(["Day", "Highest MW", "Expected between", "At", "Lowest MW", "Its hours"], rows)


def scores_table(scores: Iterable[Score]) -> str:
    """The models, the best first."""
    return table(
        ["Model", "Off by MW", "Off by %", "Leans MW", "Highest hour off MW"],
        (
            [
                one.model,
                f"{one.mean_off:.2f}",
                f"{one.percent_off:.1f}",
                f"{one.leans:+.2f}",
                f"{one.peak_off:.2f}",
            ]
            for one in sorted(scores, key=lambda one: one.mean_off)
        ),
    )


def verdict(plan: CapacityPlan) -> str:
    """Whether it fits, and what moving the charging did."""
    moved = f"{plan.moved_mwh:.1f} MWh of charging waits. " if plan.moved_mwh else ""
    if plan.over_after:
        first = local(plan.over_after[0])
        count = len(plan.over_after)
        hours = f"{count} hour{'' if count == 1 else 's'}"
        return f"{moved}Over the {plan.capacity:.1f} MW it carries for {hours}, first at {first:%a %H:%M}."
    return f"{moved}It fits: {plan.headroom:.1f} MW of the {plan.capacity:.1f} MW is left at the highest hour."
