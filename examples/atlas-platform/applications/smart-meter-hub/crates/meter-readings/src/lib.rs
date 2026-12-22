//! The readings a smart meter of the Atlas grid sends every quarter of an hour, read from their CSV lines and summed per
//! household.

mod reading;
mod usage;

pub use reading::{ParseError, Reading, parse};
#[cfg(feature = "peaks")]
pub use usage::peak_hour;
pub use usage::{Usage, usage_by_household};
