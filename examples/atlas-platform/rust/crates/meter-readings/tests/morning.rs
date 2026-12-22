//! The readings of a morning, read and summed as the service and the command do.

use meter_readings::{parse, usage_by_household};

const MORNING: &str = "\
# household, quarter, watt-hours
elm-street-4,2026-11-30T07:00,310
oak-lane-1,2026-11-30T07:00,120
elm-street-4,2026-11-30T07:15,290
";

#[test]
fn a_morning_is_summed() {
    let readings = parse(MORNING).expect("the morning is read");
    let usage = usage_by_household(&readings);
    assert_eq!(usage["elm-street-4"].watt_hours, 600);
    assert_eq!(usage["oak-lane-1"].readings, 1);
}
