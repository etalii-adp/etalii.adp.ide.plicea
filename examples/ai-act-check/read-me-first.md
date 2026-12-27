# AI Act check

A small company uses four AI systems, and the EU AI Act asks something of each of them. This project finds out what, and what has to be done first. It is the project of the video "What is left for me? Engineering knowledge with an AI agent".

## How it is composed

- **Knowledge**: a mind map of what is used and what the law asks, and the table "AI systems" that came out of it: the risk of each system, why, and from when.
- **Next for the agent**: the prompt queue that was worked through, one prompt at a time.
- **Risk check**: a small Python project that reads the table instead of copying it, says what to do first, and fails its tests as long as a prohibited system is in use.

## What to try

Tick "In use" for "Mood meter in meetings" and run the tests of "Risk check": one of them fails. Running them needs Plicea on your own computer, with Python and uv.

## What it is not

The company is made up. The dates are as they were known in December 2026, and nothing here is legal advice.
