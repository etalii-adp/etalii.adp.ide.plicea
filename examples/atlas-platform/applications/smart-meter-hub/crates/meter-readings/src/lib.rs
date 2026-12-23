//! The readings a smart meter of the Atlas grid sends every quarter of an hour, read from their CSV lines, summed per
//! household, priced by a tariff and watched for what is out of the ordinary.

pub mod alarms;
mod reading;
pub mod tariffs;
mod usage;

pub use reading::{ParseError, Reading, parse};
#[cfg(feature = "peaks")]
pub use usage::peak_hour;
pub use usage::{Usage, usage_by_household};
