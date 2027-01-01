# Test suite

A designer for the cases of a test suite, each with its result.

![The Portal end-to-end suite as a table of cases with their results](test-suite.png)

## What you can do

- Keep the cases as rows, each with its result and its owner. Add, change, move and remove them in the table, or in the Toolbox and the Properties.
- Say of each case whether it passed or failed. The count of both is always in view.
- Start a new run: every result goes back to Not run, and the time it began is kept. Plicea records the results; it does not run the cases itself.
- Ask the agent to change it with you, and work on it together with others.

## How it is kept

A folder with `suite.yaml` and `cases.jsonl`. `suite.yaml` holds the cases and the last run, in YAML with each case on a line of its own.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
