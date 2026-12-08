# Implementation Plan: Backtest of the Load Forecast

**Branch**: `features/003-load-forecast-backtest` | **Spec**: [spec.md](spec.md)

## Summary

A notebook in the evaluation set of the load forecast replays each week of 2025 with the data of the week before, and writes the errors to an analysis view. The [quickstart](quickstart.md) says how it is run.
