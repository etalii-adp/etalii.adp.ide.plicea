"""The charts, drawn as SVG on the server: colours are classes of `studio.css`, so that a chart follows the theme."""

import json
import math
from collections.abc import Sequence
from dataclasses import dataclass

import numpy as np
from atlas_load import HourlySeries, Score
from atlas_load.calendar import local
from atlas_load.series import Values
from markupsafe import Markup, escape

from atlas_forecast_studio.studio import Outlook

WIDTH, HEIGHT = 960, 340
LEFT, RIGHT, TOP, BOTTOM = 46, 16, 16, 44
BEFORE = 24


@dataclass(frozen=True)
class Scale:
    """Places on the chart: of an hour from the left, and of a load from the top."""

    hours: int
    low: float
    high: float
    width: float = WIDTH
    height: float = HEIGHT

    def x(self, hour: float) -> float:
        return LEFT + (self.width - LEFT - RIGHT) * hour / max(self.hours - 1, 1)

    def y(self, value: float) -> float:
        return TOP + (self.height - TOP - BOTTOM) * (self.high - value) / (self.high - self.low)

    def line(self, values: Values, first: int = 0) -> str:
        points = [f"{self.x(first + at):.1f},{self.y(value):.1f}" for at, value in enumerate(values)]
        return "M" + "L".join(points)

    def band(self, low: Values, high: Values, first: int = 0) -> str:
        back = [f"{self.x(first + at):.1f},{self.y(low[at]):.1f}" for at in reversed(range(len(low)))]
        return f"{self.line(high, first)}L{'L'.join(back)}Z"


def ticks(low: float, high: float, about: int = 5) -> list[float]:
    """Round numbers from under the lowest value to over the highest, about so many."""
    rough = (high - low) / about or 1
    size = 10 ** math.floor(math.log10(rough))
    step = next(size * by for by in (1, 2, 5, 10) if size * by >= rough)
    return [step * at for at in range(math.floor(low / step), math.ceil(high / step) + 1)]


def outlook_chart(one: Outlook) -> Markup:
    """The day before and the hours to come: what was measured, what is expected and its band, and the capacity."""
    before = one.history.load.last(BEFORE)
    expected, after = one.forecast.expected, one.plan.after
    moved = one.plan.moved_mwh > 0
    # the last hour of the day before is where the expected line starts, so that the two meet
    joined = before.last(1).followed_by(after)
    everything = np.concatenate([before.values, one.forecast.low.values, one.forecast.high.values, after.values])
    marks = ticks(min(0, float(everything.min())), max(float(everything.max()), one.plan.capacity))
    scale = Scale(BEFORE + len(after), marks[0], marks[-1])

    parts = [_axes(scale, marks, before.followed_by(after))]
    parts.append(f'<path class="band" d="{scale.band(one.forecast.low.values, one.forecast.high.values, BEFORE)}"/>')
    parts.append(_capacity(scale, one.plan.capacity))
    if one.forecast.low.values.min() < -0.6 * one.plan.capacity:
        parts.append(_capacity(scale, -one.plan.capacity))
    now = scale.x(BEFORE - 0.5)
    parts.append(f'<line class="now" x1="{now:.1f}" x2="{now:.1f}" y1="{TOP}" y2="{HEIGHT - BOTTOM}"/>')
    parts.append(f'<path class="line measured" d="{scale.line(before.values)}"/>')
    if moved:
        parts.append(f'<path class="line unmoved" d="{scale.line(expected.values, BEFORE)}"/>')
    parts.append(f'<path class="line expected" d="{scale.line(joined.values, BEFORE - 1)}"/>')
    parts.append('<g class="pointer" hidden><line class="cross"/><circle class="dot" r="4"/></g>')

    points = [
        {
            "t": f"{local(time):%a %d %b %H:%M}",
            "x": round(scale.x(at), 1),
            "y": round(scale.y(value), 1),
            "m": round(value, 1),
        }
        for at, (time, value) in enumerate(before)
    ]
    for at, (time, value) in enumerate(after):
        point = {
            "t": f"{local(time):%a %d %b %H:%M}",
            "x": round(scale.x(BEFORE + at), 1),
            "y": round(scale.y(value), 1),
            "e": round(value, 1),
            "l": round(float(one.forecast.low.values[at]), 1),
            "h": round(float(one.forecast.high.values[at]), 1),
        }
        if moved:
            point["u"] = round(float(expected.values[at]), 1)
        points.append(point)
    label = f"{one.area.name}: the day before and the {len(after)} hours to come, against {one.plan.capacity:.1f} MW"
    return Markup(
        f'<svg class="chart" viewBox="0 0 {WIDTH} {HEIGHT}" role="img" aria-label="{escape(label)}" '
        f'data-points="{escape(json.dumps(points))}" data-top="{TOP}" data-bottom="{HEIGHT - BOTTOM}">'
        f"{''.join(parts)}</svg>"
    )


def spark(one: Outlook) -> Markup:
    """The hours to come in small, with the capacity, for a card."""
    values = one.plan.after.values
    low, high = min(0.0, float(values.min())), max(float(values.max()), one.plan.capacity) * 1.05
    width, height = 260, 64

    def at(hour: int, value: float) -> str:
        return f"{width * hour / (len(values) - 1):.1f},{height * (high - value) / (high - low):.1f}"

    line = "L".join(at(hour, value) for hour, value in enumerate(values))
    capacity = height * (high - one.plan.capacity) / (high - low)
    return Markup(
        f'<svg class="spark" viewBox="0 0 {width} {height}" preserveAspectRatio="none" aria-hidden="true">'
        f'<line class="capacity" x1="0" x2="{width}" y1="{capacity:.1f}" y2="{capacity:.1f}"/>'
        f'<path class="line expected" d="M{line}"/></svg>'
    )


def scores_chart(scores: Sequence[Score]) -> Markup:
    """How far each model was off, as bars with their value beside them."""
    row, names, width = 40, 170, 720
    highest = max(one.mean_off for one in scores)
    parts = []
    for at, one in enumerate(scores):
        long = (width - names - 70) * one.mean_off / highest
        top = at * row
        said = f"{one.model}: off by {one.mean_off:.2f} MW, {one.percent_off:.1f} % of the load"
        parts.append(
            f'<g class="bar"><title>{escape(said)}</title>'
            f'<rect class="hit" x="0" y="{top}" width="{width}" height="{row}"/>'
            f'<text class="name" x="{names - 12}" y="{top + 25}" text-anchor="end">{escape(one.model)}</text>'
            f'<path class="fill" d="M{names},{top + 10}h{max(long - 4, 0):.1f}q4,0 4,4v12q0,4 -4,4H{names}Z"/>'
            f'<text class="value" x="{names + long + 8:.1f}" y="{top + 25}">{one.mean_off:.2f} MW</text></g>'
        )
    label = "How far each model was off, the best first"
    return Markup(
        f'<svg class="bars" viewBox="0 0 {width} {row * len(scores)}" role="img" aria-label="{label}">'
        f'<line class="axis" x1="{names}" x2="{names}" y1="0" y2="{row * len(scores)}"/>{"".join(parts)}</svg>'
    )


def _axes(scale: Scale, marks: Sequence[float], hours: HourlySeries) -> str:
    parts = []
    for value in marks:
        y = scale.y(value)
        kind = "axis" if value == 0 else "grid"
        parts.append(f'<line class="{kind}" x1="{LEFT}" x2="{WIDTH - RIGHT}" y1="{y:.1f}" y2="{y:.1f}"/>')
        parts.append(f'<text class="tick" x="{LEFT - 8}" y="{y + 4:.1f}" text-anchor="end">{value:g}</text>')
    # a mark every six hours where they fit, and each day named at its start
    each = 6 if len(hours) <= 80 else 12 if len(hours) <= 130 else 24
    for at, (time, _) in enumerate(hours):
        clock = local(time)
        if clock.hour % each == 0 and scale.x(at) < WIDTH - 40:
            shown = f"{clock:%H:%M}" if each < 24 else ""
            parts.append(
                f'<text class="tick" x="{scale.x(at):.1f}" y="{HEIGHT - 26}" text-anchor="middle">{shown}</text>'
            )
            if clock.hour == 0:
                parts.append(f'<text class="day" x="{scale.x(at):.1f}" y="{HEIGHT - 8}">{clock:%a %d %b}</text>')
                x = scale.x(at)
                parts.append(f'<line class="grid" x1="{x:.1f}" x2="{x:.1f}" y1="{TOP}" y2="{HEIGHT - BOTTOM}"/>')
    return "".join(parts)


def _capacity(scale: Scale, capacity: float) -> str:
    y = scale.y(capacity)
    return (
        f'<line class="capacity" x1="{LEFT}" x2="{WIDTH - RIGHT}" y1="{y:.1f}" y2="{y:.1f}"/>'
        f'<text class="limit" x="{LEFT + 6}" y="{y - 6:.1f}">Capacity {abs(capacity):.1f} MW</text>'
    )
