# Feature Specification: Backtest of the Load Forecast

**Feature Branch**: `features/003-load-forecast-backtest`

**Created**: 2026-11-18

**Status**: Approved by Mei Tanaka on 2026-11-20.

**Input**: "Before we trust the load forecast for planning, show how it would have done on last year."

## User Scenarios & Testing

### User Story 1 - A planner sees how the forecast did on last year (Priority: P1)

A planner opens the backtest and sees, for every week of last year, the forecast against what was measured, and the error per region.

## Requirements

- **FR-001**: The backtest MUST forecast every week of a past year with only the data known before that week.
- **FR-002**: It MUST show the error per region and per week.

## Assumptions

- The 2025 measurements are complete by the time the backtest runs.
