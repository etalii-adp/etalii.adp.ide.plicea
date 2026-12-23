"""The forecasters: each learns from a history, and says the load of the hours after it."""

from atlas_load.models.base import Forecaster, NotTrained
from atlas_load.models.blend import Blend
from atlas_load.models.regression import WeatherRegression
from atlas_load.models.seasonal import LastWeek
from atlas_load.models.similar import SimilarDays

__all__ = ["Blend", "Forecaster", "LastWeek", "NotTrained", "SimilarDays", "WeatherRegression"]
