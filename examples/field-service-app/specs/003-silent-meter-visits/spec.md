# Feature Specification: Visits to Silent Meters

**Feature Branch**: `features/003-silent-meter-visits`

**Created**: 2026-11-26

**Status**: Draft, waits on the Atlas Platform's alerts for silent meters.

**Input**: "The Atlas Platform will put a silent meter in the field team's queue. Turn that into a visit on the next planning day."

## User Scenarios & Testing

### User Story 1 - A silent meter becomes a visit (Priority: P1)

A meter that sends no reading for a day is put in the field team's queue by the Atlas Platform. The next planning day holds a visit to it, with its address, its last reading and the steps of a check of a silent meter.

## Requirements

- **FR-001**: A silent meter in the field team's queue MUST become a visit on the next planning day of the crew of its district.
- **FR-002**: The visit MUST show the meter's last reading and when it was sent.
- **FR-003**: A meter that speaks again before the visit MUST have its visit taken off the planning.
