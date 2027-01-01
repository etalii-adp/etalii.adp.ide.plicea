# Release pipeline

A diagram of how a solution is released: its stages from the artifacts to shifting the traffic, with the gates between them.

![The stages of Deploy to production, the approval gate marked](release-pipeline.png)

## What you can do

- Draw the stages of a release from the Toolbox, and connect them by drawing an arrow from one to the next.
- Say in the Properties what a stage is for, what happens when it fails, how often it is tried again and how long it may take.
- Mark a stage as new, wrong or waiting for an approval, and put notes beside it.
- Ask the agent to change it with you, and work on it together with others.

## How it is kept

A folder with `pipeline.did` (the diagram) and `stages.yaml`.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
