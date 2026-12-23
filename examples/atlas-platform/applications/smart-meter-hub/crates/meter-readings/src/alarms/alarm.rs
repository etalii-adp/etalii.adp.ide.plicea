//! A warning, and who hears it.

/// Something about a meter that someone should look at.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Alarm {
    /// More was used in a quarter of an hour than the connection is meant for.
    Overload { household: String, watt_hours: u32 },
    /// A meter measured nothing, several quarters in a row.
    Silence { household: String, quarters: usize },
}

/// Who hears the alarms.
pub trait AlarmSink {
    fn raise(&mut self, alarm: Alarm);
}

/// A list keeps every alarm it hears.
impl AlarmSink for Vec<Alarm> {
    fn raise(&mut self, alarm: Alarm) {
        self.push(alarm);
    }
}
