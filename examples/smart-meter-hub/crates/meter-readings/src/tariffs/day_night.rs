//! The tariff of two prices, by the hour.

use super::{FlatTariff, Millicents, Tariff};
use crate::Reading;

/// One price from seven in the morning until eleven at night, and another in the hours between.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct DayNightTariff {
    pub day: FlatTariff,
    pub night: FlatTariff,
}

impl DayNightTariff {
    pub fn new(day: Millicents, night: Millicents) -> Self {
        Self {
            day: FlatTariff {
                per_kilowatt_hour: day,
            },
            night: FlatTariff {
                per_kilowatt_hour: night,
            },
        }
    }

    /// The price that holds at the time of a reading.
    pub fn at(&self, reading: &Reading) -> &FlatTariff {
        match reading.hour() {
            Some(7..=22) => &self.day,
            _ => &self.night,
        }
    }
}

impl Tariff for DayNightTariff {
    fn name(&self) -> &str {
        "Day and night"
    }

    fn price_of(&self, reading: &Reading) -> Millicents {
        self.at(reading).price_of(reading)
    }
}
