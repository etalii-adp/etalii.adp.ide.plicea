"""Starts the application on this computer."""

import argparse
import threading
import webbrowser
from collections.abc import Sequence

import uvicorn

from atlas_forecast_studio.app import create_app

HOST = "127.0.0.1"


def main(words: Sequence[str] | None = None) -> None:
    parser = argparse.ArgumentParser(prog="atlas-forecast-studio", description="Shows the load to come.")
    parser.add_argument("--port", type=int, default=8750, help="the port to listen on (default: 8750)")
    parser.add_argument("--open", action="store_true", help="open the browser as well")
    given = parser.parse_args(words)
    address = f"http://{HOST}:{given.port}"
    print(f"Load Forecast Studio is at {address}", flush=True)
    if given.open:
        # a moment later, once the server listens
        threading.Timer(1, webbrowser.open, [address]).start()
    uvicorn.run(create_app(), host=HOST, port=given.port, log_level="warning")
