"""Every forecaster learns and forecasts alike; the ones that look at the weather beat the one that does not."""

from datetime import timedelta

import numpy as np
import pytest
from atlas_load import MODELS, Forecaster, History, SeriesError, backtest, forecast
from atlas_load.calendar import DayKind
from atlas_load.models import Blend, LastWeek, NotTrained, SimilarDays, WeatherRegression


@pytest.mark.parametrize("model", MODELS)
def test_forecasts_the_hours_after_the_history(model: str, harbour: History) -> None:
    result = MODELS[model]().train(harbour).predict(30)
    assert result.start == harbour.now
    assert len(result) == 30
    assert 0 < result.values.max() < 2 * harbour.load.values.max()


@pytest.mark.parametrize("model", MODELS)
def test_refuses_to_forecast_untrained_or_past_the_weather(model: str, harbour: History) -> None:
    with pytest.raises(NotTrained):
        MODELS[model]().predict(24)
    with pytest.raises(SeriesError, match="168 hours ahead"):
        MODELS[model]().train(harbour).predict(169)


def test_last_week_is_last_week(harbour: History) -> None:
    result = LastWeek().train(harbour).predict(48)
    assert np.array_equal(result.values, harbour.load.last(168).values[:48])


def test_similar_days_are_of_the_same_sort(harbour: History) -> None:
    model = SimilarDays(days=4)
    model.train(harbour)
    near = model.similar_to(harbour.now + timedelta(days=5))  # a Sunday
    assert [one.kind for one, _ in near] == [DayKind.SUNDAY] * 4
    away = [far for _, far in near]
    assert away == sorted(away)


def test_the_regression_finds_what_the_cold_does(meadow: History) -> None:
    model = WeatherRegression().train(meadow)
    expected = model.predict(48)
    colder = meadow.weather.temperature.values.copy()
    colder[-168:] -= 5
    weather = type(meadow.weather)(meadow.weather.temperature.replaced(colder), meadow.weather.sun)
    in_the_cold = WeatherRegression().train(History(meadow.area, meadow.load, weather)).predict(48)
    # 6,100 heat pumps that take 0.11 kW for each degree, and five degrees of it
    assert (in_the_cold.values - expected.values).mean() == pytest.approx(6100 * 0.00011 * 5, rel=0.35)


def test_the_blend_leans_to_what_was_right(harbour: History) -> None:
    class Nothing(Forecaster):
        name = "Nothing"

        def expect(self, hours: int):  # type: ignore[no-untyped-def]
            return LastWeek().train(self.history).predict(hours).replaced(np.zeros(hours))

    blend = Blend([SimilarDays(), Nothing()])
    blend.train(harbour)
    assert sum(blend.weights) == pytest.approx(1)
    assert blend.weights[0] > 0.95


def test_the_weather_beats_last_week(meadow: History) -> None:
    plain = backtest(meadow, LastWeek, forecasts=8)
    for model in (Blend, WeatherRegression, SimilarDays):
        score = backtest(meadow, model, forecasts=8)
        assert score.mean_off < plain.mean_off / 2, model.name
        assert len(score.by_day_ahead) == 2


def test_the_band_holds_what_is_expected_and_most_of_what_comes(meadow: History) -> None:
    was = meadow.until(meadow.now - timedelta(days=3))
    result = forecast(was, hours=48, model="regression", checks=8)
    assert (result.low.values <= result.expected.values).all()
    assert (result.high.values >= result.expected.values).all()
    came = meadow.load.between(result.expected.start, result.expected.end).values
    assert ((came >= result.low.values) & (came <= result.high.values)).mean() > 0.6


def test_refuses_a_model_that_is_not_there(harbour: History) -> None:
    with pytest.raises(KeyError, match="no model crystal-ball"):
        forecast(harbour, model="crystal-ball")
