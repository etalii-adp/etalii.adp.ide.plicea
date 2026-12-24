//! What the meter service answers: a request by its first line in, an answer out, without a network, so that a test
//! asks it as a browser does.

mod source;
mod watch;

use std::error::Error;

use meter_readings::alarms::UsageWatch;
use meter_readings::tariffs::{Tariff, bill_by_household};
use meter_readings::{Reading, usage_by_household};

pub use source::{FileReadings, ReadingSource, SampleReadings};
pub use watch::AlarmLog;

/// An answer of the service.
#[derive(Debug, PartialEq, Eq)]
pub struct Answer {
    pub status: &'static str,
    pub body: String,
}

/// The service: it answers with the readings of its source, priced by its tariff, and has them watched.
pub struct MeterService {
    source: Box<dyn ReadingSource>,
    tariff: Box<dyn Tariff>,
    watch: UsageWatch<AlarmLog>,
}

impl MeterService {
    pub fn new(
        source: Box<dyn ReadingSource>,
        tariff: Box<dyn Tariff>,
        watch: UsageWatch<AlarmLog>,
    ) -> Self {
        Self {
            source,
            tariff,
            watch,
        }
    }

    /// Reads what there is once, and warns of what is out of the ordinary.
    pub fn check(&mut self) -> Result<(), Box<dyn Error>> {
        for reading in &self.source.readings()? {
            self.watch.follow(reading);
        }
        Ok(())
    }

    /// Answers the first line of a request, as `GET /usage HTTP/1.1`.
    pub fn answer(&self, request: &str) -> Answer {
        let mut words = request.split_whitespace();
        match (words.next(), words.next()) {
            (Some("GET"), Some("/health")) => ok(r#"{"status":"ok"}"#.into()),
            (Some("GET"), Some("/usage")) => self.with_readings(usage_json),
            (Some("GET"), Some("/bills")) => {
                self.with_readings(|readings| bills_json(readings, self.tariff.as_ref()))
            }
            (Some("GET"), _) => Answer {
                status: "404 Not Found",
                body: r#"{"error":"There is /usage, /bills and /health."}"#.into(),
            },
            _ => Answer {
                status: "405 Method Not Allowed",
                body: r#"{"error":"Only GET is answered."}"#.into(),
            },
        }
    }

    fn with_readings(&self, json: impl Fn(&[Reading]) -> String) -> Answer {
        match self.source.readings() {
            Ok(readings) => ok(json(&readings)),
            Err(_) => Answer {
                status: "503 Service Unavailable",
                body: r#"{"error":"The readings could not be read."}"#.into(),
            },
        }
    }
}

fn ok(body: String) -> Answer {
    Answer {
        status: "200 OK",
        body,
    }
}

fn usage_json(readings: &[Reading]) -> String {
    let households: Vec<String> = usage_by_household(readings)
        .into_iter()
        .map(|(household, usage)| {
            format!(
                r#"{{"household":"{household}","wattHours":{},"readings":{}}}"#,
                usage.watt_hours, usage.readings
            )
        })
        .collect();
    format!("[{}]", households.join(","))
}

/* what each household pays, by day and by night, in thousandths of a cent */
fn bills_json(readings: &[Reading], tariff: &dyn Tariff) -> String {
    let households: Vec<String> = bill_by_household(readings, tariff)
        .into_iter()
        .map(|(household, bill)| {
            format!(
                r#"{{"household":"{household}","tariff":"{}","millicents":{}}}"#,
                bill.tariff, bill.price
            )
        })
        .collect();
    format!("[{}]", households.join(","))
}

#[cfg(test)]
mod tests {
    use super::*;
    use meter_readings::tariffs::{DayNightTariff, FlatTariff};

    fn service(tariff: Box<dyn Tariff>) -> MeterService {
        let watch = UsageWatch::new(300, 4, AlarmLog::default());
        MeterService::new(Box::new(SampleReadings), tariff, watch)
    }

    fn by_day_and_night() -> MeterService {
        service(Box::new(DayNightTariff::new(31_000, 24_000)))
    }

    #[test]
    fn answers_the_usage_of_each_household() {
        assert_eq!(
            by_day_and_night().answer("GET /usage HTTP/1.1").body,
            r#"[{"household":"elm-street-4","wattHours":600,"readings":2},{"household":"oak-lane-1","wattHours":255,"readings":2}]"#
        );
    }

    #[test]
    fn answers_the_bills_of_the_tariff_it_was_given() {
        assert_eq!(
            by_day_and_night().answer("GET /bills HTTP/1.1").body,
            r#"[{"household":"elm-street-4","tariff":"Day and night","millicents":18600},{"household":"oak-lane-1","tariff":"Day and night","millicents":7905}]"#
        );
        let flat = service(Box::new(FlatTariff {
            per_kilowatt_hour: 10_000,
        }));
        assert_eq!(
            flat.answer("GET /bills HTTP/1.1").body,
            r#"[{"household":"elm-street-4","tariff":"Flat","millicents":6000},{"household":"oak-lane-1","tariff":"Flat","millicents":2550}]"#
        );
    }

    #[test]
    fn warns_of_what_is_out_of_the_ordinary() {
        let mut service = by_day_and_night();
        service.check().unwrap();
        assert_eq!(service.watch.finish().written, 1);
    }

    #[test]
    fn says_that_its_readings_cannot_be_read() {
        let gone = Box::new(FileReadings::new("gone.csv".into()));
        let mut service = by_day_and_night();
        service.source = gone;
        assert_eq!(
            service.answer("GET /usage HTTP/1.1").status,
            "503 Service Unavailable"
        );
    }

    #[test]
    fn refuses_what_it_does_not_have() {
        let service = by_day_and_night();
        assert_eq!(
            service.answer("GET /prices HTTP/1.1").status,
            "404 Not Found"
        );
        assert_eq!(
            service.answer("POST /usage HTTP/1.1").status,
            "405 Method Not Allowed"
        );
    }
}
