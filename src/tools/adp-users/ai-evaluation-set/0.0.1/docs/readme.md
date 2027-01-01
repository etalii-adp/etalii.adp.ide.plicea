# Evaluation set

A designer for the scenarios an AI agent or model is evaluated with, each with its expected outcome and its last result.

![The Triage golden set as a table of scenarios with their results](ai-evaluation-set.png)

## What you can do

- Keep the scenarios as rows, each with its result and its owner. Add, change, move and remove them in the table, or in the Toolbox and the Properties.
- Say of each scenario whether it passed or failed. The count of both is always in view.
- Start a new run: every result goes back to Not run, and the time it began is kept. Plicea records the results; it does not run the scenarios itself.
- Ask the agent to change it with you, and work on it together with others.

## How it is kept

One `.eval.jsonl` file, a scenario per line.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
