# Feature Specification: Outage Map Page

**Feature Branch**: `features/001-outage-map`

**Created**: 2026-10-02

**Status**: Approved by Priya Nair on 2026-10-04; released in 0.8.

**Input**: "Customers call us to ask whether their street has an outage. Show it to them on a map."

## User Scenarios & Testing

### User Story 1 - A customer sees whether their street has an outage (Priority: P1)

A customer opens the portal's outage page, types their postcode, and sees the map centred on their street with every current outage drawn as an area, each with its expected end.

**Acceptance Scenarios**:

1. **Given** an outage on the customer's street, **When** they type their postcode, **Then** the map shows the outage's area and its expected end.
2. **Given** no outage nearby, **When** they type their postcode, **Then** the page says that there is no known outage there.

## Requirements

- **FR-001**: The page MUST show every current outage as an area on the map, with its expected end.
- **FR-002**: The page MUST be found from the portal's home page in one step.
- **FR-003**: The map MUST be refreshed at least every five minutes.

## Success Criteria

- **SC-001**: Calls about outages drop by a third in the first month after release.
