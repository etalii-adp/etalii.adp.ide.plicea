# Feature Specification: Photos of the Meter Before and After

**Feature Branch**: `features/002-photo-evidence`

**Created**: 2026-11-04

**Status**: Approved by Priya Nair on 2026-11-09; being built for 0.6.

**Input**: "When a customer disputes a reading we have nothing to show. Let the technician photograph the meter before and after the work."

## User Scenarios & Testing

### User Story 1 - A technician photographs the meter before and after (Priority: P1)

A visit whose kind asks for photos cannot be closed until the technician took one of the meter before the work and one after it. The photos are sent after the visit itself, last of all, since they are the largest.

**Acceptance Scenarios**:

1. **Given** a meter exchange, **When** the technician tries to close it without a photo after the work, **Then** the app says which photo is missing.
2. **Given** a closed visit with two photos and no signal, **When** the device is back in reach of the network, **Then** the visit is sent first and its photos after it.

## Requirements

- **FR-001**: A kind of visit MUST say which photos it asks for.
- **FR-002**: A visit MUST NOT be closed while a photo its kind asks for is missing.
- **FR-003**: Photos MUST be sent after every visit that waits in the queue.
- **FR-004**: A photo MUST carry the time it was taken and the meter's number.

## Success Criteria

- **SC-001**: Every disputed reading of the pilot can be answered with a photo.
