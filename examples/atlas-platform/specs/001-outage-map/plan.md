# Implementation Plan: Outage Map Page

**Branch**: `features/001-outage-map` | **Spec**: [spec.md](spec.md)

## Summary

The portal gains a page that draws the outage areas of the outage feed on the map component of the design system, refreshed every five minutes. See the [contract](contracts/outage-feed.md) for what is read.

## Constitution Check

| Principle | How the plan meets it |
| --- | --- |
| I. Customers First | Scenario 1 is what a caller asks today. |
| II. Data Has One Owner | The page reads the grid operations team's published outage view. |
| III. Tested Before Released | The two scenarios run on staging. |
| IV. Plain Language | Times are shown as "back by 14:30". |
