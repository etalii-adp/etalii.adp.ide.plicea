"""Starts the collector as a module: python -m reading_collector."""

import sys

from reading_collector.cli import main

if __name__ == "__main__":
    sys.exit(main())
