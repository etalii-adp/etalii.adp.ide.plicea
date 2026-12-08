# Tasks: Tariff Classes in the Ontology

## Phase 1: Foundational

- [x] T001 Add `TariffClass` and its validity to `ontology/asset-model/model.did` [FR-001]
- [x] T002 [P] Load the eleven classes billing knows as instances [FR-001]

## Phase 2: User Story 1 - An analyst groups consumption by tariff class (P1)

- [x] T003 [US1] Relate every `Connection` to its tariff class [FR-002]
- [ ] T004 [US1] Add the tariff class to the consumption view in `data-analysis/views/consumption.ded` [FR-002]
- [ ] T005 [P] [US1] Check that every connection names a class, in the ontology conformance procedure [FR-002]

## Phase 3: User Story 2 - Billing reads the classes from the ontology (P2)

- [ ] T006 [US2] Read the classes from the ontology in billing's import [FR-003]
- [ ] T007 [US2] Compare a month of invoices before and after the change [FR-003]
