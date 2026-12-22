//! What the households used, summed from their readings.

use std::collections::BTreeMap;

use crate::Reading;

/// What one household used.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct Usage {
    pub watt_hours: u64,
    /// How many readings it is the sum of.
    pub readings: usize,
}

/// Sums the readings per household, in the order of their names.
pub fn usage_by_household(readings: &[Reading]) -> BTreeMap<&str, Usage> {
    let mut usage: BTreeMap<&str, Usage> = BTreeMap::new();
    for reading in readings {
        let sum = usage.entry(&reading.household).or_default();
        sum.watt_hours += u64::from(reading.watt_hours);
        sum.readings += 1;
    }
    usage
}

/// The hour in which the most was used, as `2026-11-30T07`; the first one where several are the same.
#[cfg(feature = "peaks")]
pub fn peak_hour(readings: &[Reading]) -> Option<&str> {
    let mut hours: BTreeMap<&str, u64> = BTreeMap::new();
    for reading in readings {
        let hour = reading.at.split(':').next().unwrap_or_default();
        *hours.entry(hour).or_default() += u64::from(reading.watt_hours);
    }
    let most = hours.values().max().copied()?;
    hours
        .into_iter()
        .find(|(_, sum)| *sum == most)
        .map(|(hour, _)| hour)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn reading(household: &str, at: &str, watt_hours: u32) -> Reading {
        Reading {
            household: household.into(),
            at: at.into(),
            watt_hours,
        }
    }

    #[test]
    fn sums_each_household() {
        let readings = [
            reading("oak-lane-1", "2026-11-30T07:00", 200),
            reading("elm-street-4", "2026-11-30T07:00", 310),
            reading("oak-lane-1", "2026-11-30T07:15", 150),
        ];
        let usage = usage_by_household(&readings);
        assert_eq!(
            usage.keys().copied().collect::<Vec<_>>(),
            ["elm-street-4", "oak-lane-1"]
        );
        assert_eq!(
            usage["oak-lane-1"],
            Usage {
                watt_hours: 350,
                readings: 2,
            }
        );
    }

    #[cfg(feature = "peaks")]
    #[test]
    fn finds_the_hour_of_the_most_use() {
        let readings = [
            reading("oak-lane-1", "2026-11-30T07:00", 200),
            reading("oak-lane-1", "2026-11-30T18:00", 900),
        ];
        assert_eq!(peak_hour(&readings), Some("2026-11-30T18"));
    }

    #[test]
    #[ignore = "reads a year of quarters, which takes long"]
    fn sums_a_year_of_quarters() {
        let year = vec![reading("oak-lane-1", "2026-11-30T07:00", 100); 4 * 24 * 365];
        assert_eq!(
            usage_by_household(&year)["oak-lane-1"].watt_hours,
            3_504_000
        );
    }
}
