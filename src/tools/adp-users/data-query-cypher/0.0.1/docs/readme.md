# Cypher query

An editor for one or more Cypher statements of a solution, checked and completed as you type.

![The Customers behind a substation query, highlighted, with what may stand at the cursor offered under it](cypher-query.png)

## What you can do

- Write and change a query with its highlighting. A statement that cannot be read and a variable that was never defined are underlined and listed in **Problems**, with the line.
- Press Ctrl+Space, or type on, to be offered keywords, the functions of Neo4j, the variables, and the labels, relationship types and properties the text uses elsewhere.
- Rest the pointer on a function to read its signature and what it does, or press Ctrl+Q.
- Write a query together in a collaboration, or have the agent read and change it.

A query is checked and completed, not run: this tool connects to no database.

## How it is kept

One `.cypher` file; a `.cyp` file is opened as well.

The help while you type comes from the **Cypher language** tool, which serves every such file, whichever tool has it open.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
