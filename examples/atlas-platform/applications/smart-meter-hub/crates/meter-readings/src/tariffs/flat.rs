//! The tariff of one price.

use super::{Millicents, Tariff};
use crate::Reading;

/// The same price at every hour.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct FlatTariff {
    /// What a kilowatt-hour costs.
    pub per_kilowatt_hour: Millicents,
}

impl Tariff for FlatTariff {
    fn name(&self) -> &str {
        "Flat"
    }

    fn price_of(&self, reading: &Reading) -> Millicents {
        u64::from(reading.watt_hours) * self.per_kilowatt_hour / 1000
    }
}
