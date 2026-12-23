//! Serves the usage of a sample of readings at http://localhost:8095/usage, or at the port PORT names.

use std::io::{self, BufRead, BufReader, Write};
use std::net::{TcpListener, TcpStream};

use meter_readings::{Reading, parse};
use meter_service::answer;

const SAMPLE: &str = "\
elm-street-4,2026-11-30T07:00,310
oak-lane-1,2026-11-30T07:00,120
elm-street-4,2026-11-30T07:15,290
oak-lane-1,2026-11-30T07:15,135
";

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let port: u16 = std::env::var("PORT").map_or(Ok(8095), |port| port.parse())?;
    let readings = parse(SAMPLE)?;
    let listener = TcpListener::bind(("127.0.0.1", port))?;
    println!("The meter service listens at http://localhost:{port}/usage");
    for stream in listener.incoming() {
        if let Err(error) = stream.and_then(|stream| serve(stream, &readings)) {
            eprintln!("A request was not answered: {error}");
        }
    }
    Ok(())
}

fn serve(mut stream: TcpStream, readings: &[Reading]) -> io::Result<()> {
    let mut lines = BufReader::new(stream.try_clone()?).lines();
    let request = lines.next().transpose()?.unwrap_or_default();
    /* the headers are read to their end, so that the browser sees its request taken before it is answered */
    for line in lines {
        if line?.is_empty() {
            break;
        }
    }
    let answer = answer(&request, readings);
    println!("{request}: {}", answer.status);
    write!(
        stream,
        "HTTP/1.1 {}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        answer.status,
        answer.body.len(),
        answer.body
    )
}
