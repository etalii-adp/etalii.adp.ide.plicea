"""The charts keep to their frame, whatever the load."""

import re

import pytest
from atlas_forecast_studio.charts import HEIGHT, WIDTH, outlook_chart, ticks
from atlas_forecast_studio.studio import Choice, outlook


@pytest.mark.parametrize(
    ("low", "high", "marks"),
    [(0, 10, [0, 2, 4, 6, 8, 10]), (-12, 19, [-20, -10, 0, 10, 20]), (0, 0.4, [0, 0.1, 0.2, 0.3, 0.4])],
)
def test_the_axis_has_round_numbers(low: float, high: float, marks: list[float]) -> None:
    assert ticks(low, high) == pytest.approx(marks)


@pytest.mark.parametrize("area", ["meadow-park", "north-polder"])
def test_every_line_is_inside_the_chart(area: str) -> None:
    drawn = outlook_chart(outlook(area, Choice(hours=168, model="similar-days", flexible=40)))
    points = re.findall(r"[ML](-?[\d.]+),(-?[\d.]+)", drawn)
    assert len(points) > 500
    assert all(0 <= float(x) <= WIDTH and 0 <= float(y) <= HEIGHT for x, y in points)
