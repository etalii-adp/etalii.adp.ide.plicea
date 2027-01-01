# Data source

A designer for a source of data of a solution: how it is reached, how often, and what it delivers.

![The Smart meter readings source as a form](data-source.png)

## What you can do

- Set the connection, schedule and credentials of a source.
- Set its format and schema, the pipeline it feeds and its owner.
- Add sections and settings of your own from the Toolbox: a text, a number, a choice, a list of words, a switch, a secret or a link to another item. Rename, move and remove them in the Properties.
- Write down where a secret is kept. The secret itself never goes in the file.
- Ask the agent to change it with you, and work on it together with others.

## How it is kept

One `.source.yaml` file, in YAML with each section on a line of its own.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
