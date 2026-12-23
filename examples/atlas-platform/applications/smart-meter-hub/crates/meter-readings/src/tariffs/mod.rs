//! What the use of a household costs: a tariff prices each reading, and a bill is the sum of a household's.

mod bill;
mod day_night;
mod flat;

use crate::Reading;

pub use bill::{Bill, bill_by_household};
pub use day_night::DayNightTariff;
pub use flat::FlatTariff;

/// A thousandth of a cent, so that a quarter of an hour of use is not rounded away.
pub type Millicents = u64;

/// A way of pricing what a meter measured.
pub trait Tariff {
    /// What the tariff is called on a bill.
    fn name(&self) -> &str;
    /// What one reading costs.
    fn price_of(&self, reading: &Reading) -> Millicents;
}
