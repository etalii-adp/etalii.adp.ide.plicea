//! The watch that is kept on the readings.

use std::collections::HashMap;

use super::{Alarm, AlarmSink};
use crate::Reading;

/// Follows the readings of every household, and raises an alarm to its sink for what is out of the ordinary.
pub struct UsageWatch<S: AlarmSink> {
    /// The most a quarter of an hour may use, in watt-hours.
    pub limit: u32,
    /// How many quarters of nothing are a silence.
    pub patience: usize,
    silent: HashMap<String, usize>,
    sink: S,
}

impl<S: AlarmSink> UsageWatch<S> {
    pub fn new(limit: u32, patience: usize, sink: S) -> Self {
        Self {
            limit,
            patience,
            silent: HashMap::new(),
            sink,
        }
    }

    /// Takes the next reading.
    pub fn follow(&mut self, reading: &Reading) {
        if reading.watt_hours > self.limit {
            self.sink.raise(Alarm::Overload {
                household: reading.household.clone(),
                watt_hours: reading.watt_hours,
            });
        }
        let quarters = self.silent.entry(reading.household.clone()).or_default();
        *quarters = if reading.watt_hours == 0 {
            *quarters + 1
        } else {
            0
        };
        /* a silence is told once, when it has lasted long enough */
        if *quarters == self.patience {
            self.sink.raise(Alarm::Silence {
                household: reading.household.clone(),
                quarters: *quarters,
            });
        }
    }

    /// Ends the watch, and gives its sink back.
    pub fn finish(self) -> S {
        self.sink
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::parse;

    #[test]
    fn warns_of_too_much_and_of_nothing() {
        let readings = parse(
            "oak-lane-1,2026-11-30T07:00,9000\n\
             elm-street-4,2026-11-30T07:00,0\n\
             elm-street-4,2026-11-30T07:15,0\n\
             elm-street-4,2026-11-30T07:30,0",
        )
        .unwrap();
        let mut watch = UsageWatch::new(5000, 2, Vec::new());
        readings.iter().for_each(|reading| watch.follow(reading));
        assert_eq!(
            watch.finish(),
            [
                Alarm::Overload {
                    household: "oak-lane-1".into(),
                    watt_hours: 9000,
                },
                Alarm::Silence {
                    household: "elm-street-4".into(),
                    quarters: 2,
                },
            ]
        );
    }
}
