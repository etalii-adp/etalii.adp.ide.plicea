"""The plainest forecast there is, which every other has to beat: it goes as it went a week ago."""

import numpy as np

from atlas_load.models.base import Forecaster
from atlas_load.series import HOURS_PER_WEEK, HourlySeries


class LastWeek(Forecaster):
    """Each hour is what it was at the same hour of the same day a week before."""

    name = "Last week"
    about = "Each hour as it was a week before."

    def expect(self, hours: int) -> HourlySeries:
        load = self.history.load
        week = load.last(HOURS_PER_WEEK).values
        return HourlySeries(load.end, np.resize(week, hours))
