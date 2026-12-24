//! Serves the usage of the households at http://localhost:8095/usage, or at the port PORT names. READINGS names a file
//! of readings, instead of the sample, and TARIFF is day-night or flat.

use std::env;
use std::error::Error;
use std::io::{self, BufRead, BufReader, Write};
use std::net::{TcpListener, TcpStream};

use meter_readings::alarms::UsageWatch;
use meter_readings::tariffs::{DayNightTariff, FlatTariff, Tariff};
use meter_service::{AlarmLog, FileReadings, MeterService, ReadingSource, SampleReadings};

fn main() -> Result<(), Box<dyn Error>> {
    let port: u16 = env::var("PORT").map_or(Ok(8095), |port| port.parse())?;
    /* the service is put together here, and nowhere else */
    let watch = UsageWatch::new(300, 4, AlarmLog::default());
    let mut service = MeterService::new(source(), tariff()?, watch);
    service.check()?;
    let listener = TcpListener::bind(("127.0.0.1", port))?;
    println!("The meter service listens at http://localhost:{port}/usage");
    for stream in listener.incoming() {
        if let Err(error) = stream.and_then(|stream| serve(stream, &service)) {
            eprintln!("A request was not answered: {error}");
        }
    }
    Ok(())
}

/* the file of readings that is named, or the sample */
fn source() -> Box<dyn ReadingSource> {
    match env::var("READINGS") {
        Ok(path) => Box::new(FileReadings::new(path.into())),
        Err(_) => Box::new(SampleReadings),
    }
}

/* what the bills are worked out with */
fn tariff() -> Result<Box<dyn Tariff>, String> {
    match env::var("TARIFF").as_deref() {
        Ok("day-night") | Err(_) => Ok(Box::new(DayNightTariff::new(31_000, 24_000))),
        Ok("flat") => Ok(Box::new(FlatTariff {
            per_kilowatt_hour: 28_000,
        })),
        Ok(other) => Err(format!("TARIFF is day-night or flat, and not {other}.")),
    }
}

fn serve(mut stream: TcpStream, service: &MeterService) -> io::Result<()> {
    let mut lines = BufReader::new(stream.try_clone()?).lines();
    let request = lines.next().transpose()?.unwrap_or_default();
    /* the headers are read to their end, so that the browser sees its request taken before it is answered */
    for line in lines {
        if line?.is_empty() {
            break;
        }
    }
    let answer = service.answer(&request);
    println!("{request}: {}", answer.status);
    write!(
        stream,
        "HTTP/1.1 {}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        answer.status,
        answer.body.len(),
        answer.body
    )
}
