# PromQL query

An editor for one PromQL query of a solution, checked and completed as you type.

![The Gateway error rate query, highlighted, with what may stand at the cursor offered under it](promql-query.png)

## What you can do

- Write and change a query with its highlighting. A query that cannot be read, and a function that is given what it does not take, are underlined and listed in **Problems**, with the line.
- Press Ctrl+Space, or type on, to be offered functions, aggregations, the units of a duration, and the metrics and labels the query uses elsewhere.
- Rest the pointer on a function or an aggregation to read what it does, or press Ctrl+Q.
- Write a query together in a collaboration, or have the agent read and change it.

A query is checked and completed, not run: this tool connects to no database.

## How it is kept

One `.promql` file.

The help while you type comes from the **PromQL language** tool, which serves every such file, whichever tool has it open.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
