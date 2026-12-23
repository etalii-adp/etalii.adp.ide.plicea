//! What the meter service answers: a request by its first line in, an answer out, without a network, so that a test
//! asks it as a browser does.

use meter_readings::tariffs::{DayNightTariff, bill_by_household};
use meter_readings::{Reading, usage_by_household};

/// An answer of the service.
#[derive(Debug, PartialEq, Eq)]
pub struct Answer {
    pub status: &'static str,
    pub body: String,
}

/// Answers the first line of a request, as `GET /usage HTTP/1.1`.
pub fn answer(request: &str, readings: &[Reading]) -> Answer {
    let mut words = request.split_whitespace();
    match (words.next(), words.next()) {
        (Some("GET"), Some("/health")) => ok(r#"{"status":"ok"}"#.into()),
        (Some("GET"), Some("/usage")) => ok(usage_json(readings)),
        (Some("GET"), Some("/bills")) => ok(bills_json(readings)),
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
fn bills_json(readings: &[Reading]) -> String {
    let tariff = DayNightTariff::new(31_000, 24_000);
    let households: Vec<String> = bill_by_household(readings, &tariff)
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
    use meter_readings::parse;

    #[test]
    fn answers_the_usage_of_each_household() {
        let readings = parse("elm-street-4,2026-11-30T07:00,310").unwrap();
        assert_eq!(
            answer("GET /usage HTTP/1.1", &readings).body,
            r#"[{"household":"elm-street-4","wattHours":310,"readings":1}]"#
        );
    }

    #[test]
    fn answers_the_bill_of_each_household() {
        let readings = parse("elm-street-4,2026-11-30T07:00,310").unwrap();
        assert_eq!(
            answer("GET /bills HTTP/1.1", &readings).body,
            r#"[{"household":"elm-street-4","tariff":"Day and night","millicents":9610}]"#
        );
    }

    #[test]
    fn refuses_what_it_does_not_have() {
        assert_eq!(answer("GET /prices HTTP/1.1", &[]).status, "404 Not Found");
        assert_eq!(
            answer("POST /usage HTTP/1.1", &[]).status,
            "405 Method Not Allowed"
        );
    }
}
