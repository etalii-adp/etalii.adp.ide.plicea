# Feature Specification: Tariff Classes in the Ontology

**Feature Branch**: `features/002-tariff-classes`

**Created**: 2026-11-02

**Status**: Approved by Jonas Weber on 2026-11-05.

**Input**: "Billing and the forecasts each have their own list of tariffs. Put the tariff classes in the ontology so both read the same one."

## User Scenarios & Testing

### User Story 1 - An analyst groups consumption by tariff class (Priority: P1)

An analyst opens the consumption view and groups it by tariff class, and the classes are the same ones billing shows on an invoice.

### User Story 2 - Billing reads the classes from the ontology (Priority: P2)

Billing's tariff list is replaced by the ontology's, with no change on any invoice.

## Requirements

- **FR-001**: The ontology MUST hold every tariff class, with its name and its period of validity.
- **FR-002**: Every connection MUST name its tariff class.
- **FR-003**: Billing MUST read the classes from the ontology.
