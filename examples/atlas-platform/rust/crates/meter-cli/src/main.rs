//! Prints what each household used, from the file of readings it is given, or from a sample.

use meter_readings::{parse, peak_hour, usage_by_household};

const SAMPLE: &str = "\
elm-street-4,2026-11-30T07:00,310
oak-lane-1,2026-11-30T07:00,120
elm-street-4,2026-11-30T18:00,940
";

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let text = match std::env::args().nth(1) {
        Some(file) => std::fs::read_to_string(file)?,
        None => SAMPLE.to_owned(),
    };
    let readings = parse(&text)?;
    for (household, usage) in usage_by_household(&readings) {
        println!("{household:<20} {}", kilowatt_hours(usage.watt_hours));
    }
    if let Some(hour) = peak_hour(&readings) {
        println!("Most was used in the hour of {hour}.");
    }
    Ok(())
}

fn kilowatt_hours(watt_hours: u64) -> String {
    format!("{}.{:03} kWh", watt_hours / 1000, watt_hours % 1000)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn writes_kilowatt_hours_with_three_decimals() {
        assert_eq!(kilowatt_hours(1_250), "1.250 kWh");
        assert_eq!(kilowatt_hours(75), "0.075 kWh");
    }
}
