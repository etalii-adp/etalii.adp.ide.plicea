# KQL query

An editor for one or more Kusto queries, divided by empty lines of a solution, checked and completed as you type.

![The Late pipelines query, highlighted, with what may stand at the cursor offered under it](kql-query.png)

## What you can do

- Write and change a query with its highlighting. A query that cannot be read, or that names what is not there, is underlined and listed in **Problems**, with the line.
- Press Ctrl+Space, or type on, to be offered operators, functions, tables and columns.
- Rest the pointer on a column or a function to read its type, or press Ctrl+Q.
- Write a query together in a collaboration, or have the agent read and change it.

A query is checked and completed, not run: this tool connects to no database.

## The schema

Put a file named `schema.kql` in the folder of the query, or in any folder above it, with `.create table` commands, such as `.create table Readings (at: datetime, load: real)`. The nearest one is used. A table or a column it does not have is found then. Without it, a table that is not known is no mistake.

## How it is kept

One `.kql` file; a `.csl` file is opened as well.

The help while you type comes from the **KQL language** tool, which serves every such file, whichever tool has it open.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
