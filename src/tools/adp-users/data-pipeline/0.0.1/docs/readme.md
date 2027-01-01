# Data pipeline

A diagram of a data pipeline: the steps from its sources to its sinks, each with its kind.

![The steps of the Meter readings to Bronze pipeline from its sources to its sinks](data-pipeline.png)

## What you can do

- Draw the steps of a pipeline from the Toolbox: sources, validations, transformations, mappings and sinks.
- Connect them in the order the data flows, by drawing an arrow from one step to the next.
- Say in the Properties what a step is for, what happens when it fails, how often it is tried again and how long it may take.
- Mark a step as new, wrong or waiting for an approval, and put notes beside it.
- Ask the agent to change it with you, and work on it together with others.

## How it is kept

A folder with `pipeline.did` (the diagram), `mapping.yaml` and `transform.sql`.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
