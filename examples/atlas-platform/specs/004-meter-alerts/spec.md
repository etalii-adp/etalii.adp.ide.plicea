# Feature Specification: Alerts for Silent Meters

**Feature Branch**: `features/004-meter-alerts`

**Created**: 2026-11-25

**Status**: Draft, waiting for review.

**Input**: "A meter that stops sending readings is found weeks later when an invoice is estimated. Tell the field team the next day."

## User Scenarios & Testing

### User Story 1 - The field team hears of a silent meter the next day (Priority: P1)

A meter sends no reading for a day; the next morning the field team's queue holds it, with its address and its last reading.

## Requirements

- **FR-001**: A meter that sent no reading for 24 hours MUST be put in the field team's queue the next morning.
- **FR-002**: A meter MUST NOT be put in the queue twice for one silence.
