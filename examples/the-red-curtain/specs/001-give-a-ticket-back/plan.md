# Implementation Plan: Give a Ticket Back

**Branch**: `features/001-give-a-ticket-back` | **Spec**: [spec.md](spec.md)

## Summary

One class, the box office, decides everything. It asks a bank to pay, keeps the tickets in a store, and tells the visitor and the waiting list. The bank is behind an interface, so that the tests need no real one.

## Assumptions

- A code is eight characters and is never used twice.

## Constitution Check

| Principle | How the plan meets it |
| --- | --- |
| I. The Visitor Is Right First | A code is enough. No account, no reason, no form. |
| II. Every Cent Has a Reason | Only the box office asks the bank to pay. |
| III. No Surprises at the Door | A seat is freed in the same step as the ticket. |
