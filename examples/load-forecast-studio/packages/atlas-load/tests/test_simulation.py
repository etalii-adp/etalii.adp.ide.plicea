"""The history that stands in for the meters is a likely one, and the same each time."""

import numpy as np
import pytest
from atlas_load import AREAS, History, area_of, history_of
from atlas_load.weather import trailing_mean


def test_the_same_seed_gives_the_same_history(harbour: History) -> None:
    again = history_of(area_of("harbour-east"), days=180)
    assert np.array_equal(again.load.values, harbour.load.values)
    other = history_of(area_of("harbour-east"), days=180, seed=2)
    assert not np.array_equal(other.load.values, harbour.load.values)


def test_the_weather_is_known_a_week_ahead(harbour: History) -> None:
    assert len(harbour.weather) == len(harbour.load) + 7 * 24


def test_there_is_no_sun_at_night(harbour: History) -> None:
    midnights = harbour.weather.sun.values[::24]
    assert (midnights == 0).all()
    assert harbour.weather.sun.values.max() > 300


def test_the_cold_is_felt_in_a_district_of_heat_pumps(meadow: History) -> None:
    load = meadow.load.values
    heating = meadow.weather.heating[: len(load)]
    assert np.corrcoef(load, heating)[0, 1] > 0.6


@pytest.mark.parametrize("area", AREAS, ids=lambda area: area.id)
def test_every_area_stays_near_what_its_transformers_carry(area) -> None:  # type: ignore[no-untyped-def]
    highest = np.abs(history_of(area, days=365).load.values).max()
    assert 0.6 * area.capacity_mw < highest < 1.4 * area.capacity_mw


def test_refuses_an_area_that_is_not_there_and_a_history_that_is_too_short() -> None:
    with pytest.raises(KeyError, match="harbour-east, old-town"):
        area_of("atlantis")
    with pytest.raises(ValueError, match="too short"):
        history_of(AREAS[0], days=3)


def test_trailing_mean_takes_what_there_is() -> None:
    assert list(trailing_mean(np.array([2.0, 4.0, 6.0, 8.0]), 2)) == [2, 3, 5, 7]
