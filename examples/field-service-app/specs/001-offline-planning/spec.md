# Feature Specification: Offline Planning Day

**Feature Branch**: `features/001-offline-planning`

**Created**: 2026-10-16

**Status**: Approved by Jonas Weber on 2026-10-20; released in 0.4.

**Input**: "Half of our meters are in cellars without a signal. The technician has to see the whole day, and tick off the steps, without one."

## User Scenarios & Testing

### User Story 1 - A technician works through the day without a signal (Priority: P1)

A technician opens the app at the depot, drives to a cellar without a signal, opens the next visit, ticks off its steps and closes it. Back in reach of the network, the planners see the visit closed.

**Acceptance Scenarios**:

1. **Given** a day that was opened once with a signal, **When** the device has no connection, **Then** every visit of the day opens with its address, its steps and its parts.
2. **Given** a visit closed without a signal, **When** the device is back in reach of the network, **Then** the planners see it closed within a minute.
3. **Given** a visit closed without a signal, **When** the app is closed and opened again, **Then** the visit is still closed and still waits to be sent.

### User Story 2 - A technician sees what has not been sent yet (Priority: P2)

The top of the planning shows how many visits wait to be sent, and since when.

## Requirements

- **FR-001**: The planning day MUST open in full with no connection, once it was opened with one.
- **FR-002**: A closed visit MUST wait on the device until it is sent, through any number of restarts.
- **FR-003**: Visits MUST be sent in the order they were closed.
- **FR-004**: The planning MUST say how many visits wait to be sent.

## Success Criteria

- **SC-001**: No visit closed in the field is lost in the pilot.
- **SC-002**: The planners see 95% of the visits closed within five minutes of a technician being back in reach of the network.
