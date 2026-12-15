# Implementation Plan: Photos of the Meter Before and After

**Branch**: `features/002-photo-evidence` | **Spec**: [spec.md](spec.md)

## Summary

The kinds of visit gain the photos they ask for. The step list gains a step for each photo, ticked by taking it, and the sync queue sends photos in a second lane that waits for the first to be empty.

## Constitution Check

| Principle | How the plan meets it |
| --- | --- |
| I. Works Without a Signal | Photos wait on the device like visits do. |
| II. One Hand, One Glance | The camera opens from the step with one tap, and a photo is taken with the volume button. |
| III. The Planners Own the Day | Unchanged. |
| IV. Proof Before Done | This feature is that principle for meter exchanges. |
