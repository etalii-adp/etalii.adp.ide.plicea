//! What the households pay.

use std::collections::BTreeMap;

use super::{Millicents, Tariff};
use crate::Reading;

/// What one household pays for its readings.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct Bill {
    /// The name of the tariff it was worked out with.
    pub tariff: String,
    pub watt_hours: u64,
    pub price: Millicents,
}

/// Prices the readings with a tariff and sums them per household, in the order of their names.
pub fn bill_by_household<'a>(
    readings: &'a [Reading],
    tariff: &dyn Tariff,
) -> BTreeMap<&'a str, Bill> {
    let mut bills: BTreeMap<&str, Bill> = BTreeMap::new();
    for reading in readings {
        let bill = bills.entry(&reading.household).or_insert_with(|| Bill {
            tariff: tariff.name().to_owned(),
            ..Bill::default()
        });
        bill.watt_hours += u64::from(reading.watt_hours);
        bill.price += tariff.price_of(reading);
    }
    bills
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::parse;
    use crate::tariffs::{DayNightTariff, FlatTariff};

    const DAY: &str = "\
oak-lane-1,2026-11-30T06:45,1000
oak-lane-1,2026-11-30T07:00,1000
elm-street-4,2026-11-30T23:00,500
";

    #[test]
    fn a_flat_tariff_has_one_price() {
        let readings = parse(DAY).unwrap();
        let bills = bill_by_household(
            &readings,
            &FlatTariff {
                per_kilowatt_hour: 300,
            },
        );
        assert_eq!(bills["oak-lane-1"].price, 600);
        assert_eq!(bills["elm-street-4"].price, 150);
    }

    #[test]
    fn the_night_ends_at_seven_and_begins_at_eleven() {
        let readings = parse(DAY).unwrap();
        let bills = bill_by_household(&readings, &DayNightTariff::new(300, 200));
        assert_eq!(bills["oak-lane-1"].price, 500);
        assert_eq!(bills["elm-street-4"].price, 100);
        assert_eq!(bills["elm-street-4"].tariff, "Day and night");
    }
}
