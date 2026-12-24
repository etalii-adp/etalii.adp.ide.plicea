//! Where the readings of the service come from.

use std::error::Error;
use std::path::PathBuf;

use meter_readings::{Reading, parse};

/// Where readings come from.
pub trait ReadingSource {
    fn readings(&self) -> Result<Vec<Reading>, Box<dyn Error>>;
}

const SAMPLE: &str = "\
elm-street-4,2026-11-30T07:00,310
oak-lane-1,2026-11-30T07:00,120
elm-street-4,2026-11-30T07:15,290
oak-lane-1,2026-11-30T07:15,135
";

/// A few readings to look at, which are always the same.
pub struct SampleReadings;

impl ReadingSource for SampleReadings {
    fn readings(&self) -> Result<Vec<Reading>, Box<dyn Error>> {
        Ok(parse(SAMPLE)?)
    }
}

/// The readings of a file, read anew each time they are asked for.
pub struct FileReadings {
    path: PathBuf,
}

impl FileReadings {
    pub fn new(path: PathBuf) -> Self {
        Self { path }
    }
}

impl ReadingSource for FileReadings {
    fn readings(&self) -> Result<Vec<Reading>, Box<dyn Error>> {
        Ok(parse(&std::fs::read_to_string(&self.path)?)?)
    }
}
