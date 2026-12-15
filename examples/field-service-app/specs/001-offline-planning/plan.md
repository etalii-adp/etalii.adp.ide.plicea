# Implementation Plan: Offline Planning Day

**Branch**: `features/001-offline-planning` | **Spec**: [spec.md](spec.md)

## Summary

The app keeps the planning day in a store on the device and reads every screen from it. Closing a visit puts it in the sync queue, which sends what it holds oldest first whenever the device is back in reach of the network.

## Constitution Check

| Principle | How the plan meets it |
| --- | --- |
| I. Works Without a Signal | Every screen reads the store on the device, never the network. |
| II. One Hand, One Glance | The count of visits waiting is one badge at the top of the planning. |
| III. The Planners Own the Day | The day is stored as the planners sent it; the app keeps no order of its own. |
| IV. Proof Before Done | A visit waits in the queue with its ticks; photos are spec 002. |
