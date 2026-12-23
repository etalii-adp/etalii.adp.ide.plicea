//! One reading of a meter, and how it is written as a line of CSV.

use std::fmt;

/// What a meter measured in one quarter of an hour.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Reading {
    /// The household the meter is in.
    pub household: String,
    /// The quarter it was measured in, as `2026-11-30T07:15`.
    pub at: String,
    /// What was used in it, in watt-hours.
    pub watt_hours: u32,
}

impl Reading {
    /// The hour of the day it was measured in; none where its time has no hour.
    pub fn hour(&self) -> Option<u8> {
        self.at.split_once('T')?.1.split(':').next()?.parse().ok()
    }
}

/// Why a line is no reading.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParseError {
    /// The line it is on, from 1.
    pub line: usize,
    pub reason: String,
}

impl fmt::Display for ParseError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "line {}: {}", self.line, self.reason)
    }
}

impl std::error::Error for ParseError {}

/// Reads the lines of a file of readings; empty lines and those that start with `#` say nothing.
///
/// ```
/// let readings = meter_readings::parse("elm-street-4,2026-11-30T07:15,310")?;
/// assert_eq!(readings[0].watt_hours, 310);
/// # Ok::<(), meter_readings::ParseError>(())
/// ```
pub fn parse(text: &str) -> Result<Vec<Reading>, ParseError> {
    text.lines()
        .enumerate()
        .map(|(at, line)| (at + 1, line.trim()))
        .filter(|(_, line)| !line.is_empty() && !line.starts_with('#'))
        .map(|(line, text)| parse_line(text).map_err(|reason| ParseError { line, reason }))
        .collect()
}

fn parse_line(text: &str) -> Result<Reading, String> {
    let parts: Vec<&str> = text.split(',').map(str::trim).collect();
    let [household, at, watt_hours] = parts[..] else {
        return Err(format!(
            "it has {} parts where a reading has 3",
            parts.len()
        ));
    };
    let watt_hours = watt_hours
        .parse()
        .map_err(|_| format!("{watt_hours} is no number of watt-hours"))?;
    Ok(Reading {
        household: household.to_owned(),
        at: at.to_owned(),
        watt_hours,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_a_line() {
        let readings = parse("elm-street-4, 2026-11-30T07:15, 310").unwrap();
        assert_eq!(
            readings,
            [Reading {
                household: "elm-street-4".into(),
                at: "2026-11-30T07:15".into(),
                watt_hours: 310,
            }]
        );
    }

    #[test]
    fn leaves_out_comments_and_empty_lines() {
        assert_eq!(parse("# household, quarter, watt-hours\n\n").unwrap(), []);
    }

    #[test]
    fn says_the_line_that_is_wrong() {
        let error = parse("elm-street-4,2026-11-30T07:15,310\nelm-street-4,much").unwrap_err();
        assert_eq!(
            error.to_string(),
            "line 2: it has 2 parts where a reading has 3"
        );
    }
}
