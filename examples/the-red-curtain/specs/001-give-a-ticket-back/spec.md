# Feature Specification: Give a Ticket Back

**Feature Branch**: `features/001-give-a-ticket-back`

**Created**: 2026-12-14

**Status**: Built by the AI on 2026-12-18.

**Input**: "People get ill. Let them give their ticket back, and let somebody else have the seat."

## User Scenarios & Testing

### User Story 1 - A visitor gives a ticket back (Priority: P1)

A visitor who cannot come types the code of the ticket. The money goes back, the seat is free again, and the first one on the waiting list hears about it.

**Acceptance Scenarios**:

1. **Given** a ticket for a show next week, **When** the visitor gives it back, **Then** the price goes back to the account that paid it.
2. **Given** a full house and a waiting list, **When** a ticket comes back, **Then** the first one waiting gets a message.

## Requirements

- **FR-001**: A visitor MUST be able to give a ticket back with its code alone.
- **FR-002**: A ticket MUST be accepted until midnight, before the day of the show.
- **FR-003**: The visitor MUST get back the price that was paid.
- **FR-004**: A ticket MUST be paid back once.
- **FR-005**: The seat MUST be free again at once.
- **FR-006**: The first one on the waiting list MUST hear about the free seat.

## Success Criteria

- **SC-001**: Nobody at the box office handles a returned ticket by hand.
