# Tasks: Offline Planning Day

## Phase 1: Setup

- [x] T001 Add the store on the device in `app/store/day.ts`

## Phase 2: User Story 1 - A technician works through the day without a signal (P1)

- [x] T002 [P] [US1] Keep the planning day in the store when it is read in `app/store/day.ts` [FR-001]
- [x] T003 [US1] Read the planning, the visit and its steps from the store in `app/screens/` [FR-001]
- [x] T004 [US1] Put a closed visit in the sync queue in `app/sync/queue.ts` [FR-002]
- [x] T005 [US1] Send the queue oldest first when the network is back [FR-003]

## Phase 3: User Story 2 - A technician sees what has not been sent yet (P2)

- [x] T006 [US2] Show the count of visits waiting at the top of the planning [FR-004]
