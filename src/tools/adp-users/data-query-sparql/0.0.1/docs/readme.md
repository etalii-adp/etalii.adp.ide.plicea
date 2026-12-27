# SPARQL query

An editor for one SPARQL query or update of a solution, checked and completed as you type.

![The Overloaded transformers query, highlighted, with what may stand at the cursor offered under it](sparql-query.png)

## What you can do

- Write and change a query with its highlighting. A query that cannot be read and a prefix that was never declared are underlined; a prefix that is declared and not used is listed as a warning and listed in **Problems**, with the line.
- Press Ctrl+Space, or type on, to be offered keywords with their pattern, the variables of the query, functions and aggregates.
- Rest the pointer on a keyword to read what it does, or press Ctrl+Q.
- Find where a variable is used, and rename it in the whole query.
- Write a query together in a collaboration, or have the agent read and change it.

A query is checked and completed, not run: this tool connects to no database.

## How it is kept

One `.rq` file; a `.sparql` file is opened as well.

The help while you type comes from the **SPARQL language** tool, which serves every such file, whichever tool has it open.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
