"""Charging is moved out of the hours over capacity: as much is charged, and no hour is put over with it."""

from datetime import UTC, datetime

import numpy as np
import pytest
from atlas_load import HourlySeries, area_of, plan_charging
from atlas_load.capacity import charging_of

AREA = area_of("meadow-park")
MIDDAY = datetime(2026, 1, 20, 11, tzinfo=UTC)


def evening(peak: float) -> HourlySeries:
    """A day from noon with a peak at seven in the evening."""
    hours = np.arange(24)
    return HourlySeries(MIDDAY, 10 + (peak - 10) * np.exp(-(((hours - 7) / 2) ** 2)))


def test_nothing_is_moved_where_it_fits() -> None:
    plan = plan_charging(AREA, evening(18), flexible=1)
    assert plan.moved_mwh == 0
    assert plan.headroom == pytest.approx(0.5)


def test_moving_takes_the_peak_off_and_charges_as_much() -> None:
    plan = plan_charging(AREA, evening(21), flexible=0.8)
    assert len(plan.over_before) == 3
    assert plan.over_after == []
    assert plan.after.values.sum() == pytest.approx(plan.before.values.sum())
    assert plan.moved_mwh > 1
    # and it is moved to later hours, before the cars leave at seven
    more = np.flatnonzero(plan.after.values > plan.before.values)
    assert more.min() > 7
    assert more.max() < 19


def test_no_more_is_moved_than_the_cars_can_wait_for() -> None:
    plan = plan_charging(AREA, evening(30), flexible=0.5)
    assert plan.over_after
    moved = plan.before.values - plan.after.values
    assert (moved <= charging_of(AREA, plan.before) * 0.5 + 1e-9).all()
    assert plan.headroom < 0


def test_what_is_fed_back_counts_as_well() -> None:
    noon = HourlySeries(MIDDAY, np.array([-20.0, 3.0]))
    assert plan_charging(AREA, noon).over_before == [MIDDAY]


def test_refuses_a_share_that_is_none() -> None:
    with pytest.raises(ValueError, match="between 0 and 1"):
        plan_charging(AREA, evening(20), flexible=1.2)
