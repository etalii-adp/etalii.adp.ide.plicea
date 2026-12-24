//! What the service tells of the readings it answers with.

use meter_readings::alarms::{Alarm, AlarmSink};

/// Writes every alarm to the log of the service.
#[derive(Default)]
pub struct AlarmLog {
    /// How many it wrote.
    pub written: usize,
}

impl AlarmSink for AlarmLog {
    fn raise(&mut self, alarm: Alarm) {
        self.written += 1;
        match alarm {
            Alarm::Overload {
                household,
                watt_hours,
            } => eprintln!("{household} used {watt_hours} Wh in a quarter of an hour."),
            Alarm::Silence {
                household,
                quarters,
            } => eprintln!("The meter of {household} measured nothing for {quarters} quarters."),
        }
    }
}
