# SQL query

An editor for one SQL query of a solution, checked and completed as you type.

![The Peak load by feeder query, highlighted, with what may stand at the cursor offered under it](query.png)

## What you can do

- Write and change a query with its highlighting. A statement that cannot be read by its dialect is underlined and listed in **Problems**, with the line.
- Press Ctrl+Space, or type on, to be offered the columns of a table by its name or its alias, tables and views, functions, and the keywords that may stand there.
- Rest the pointer on a function, a table or a column to read what it is, or press Ctrl+Q.
- Write a query together in a collaboration, or have the agent read and change it.

A query is checked and completed, not run: this tool connects to no database.

## The schema

Put a file named `schema.sql` in the folder of the query, or in any folder above it, with `create table` and `create view` statements. The nearest one is used. The columns are offered with their types. Without it, the columns offered are those the query itself uses of a table; a table that is not known is never called a mistake.

## How it is kept

One `.sql` file.

The help while you type comes from the **SQL language** tool, which serves every such file, whichever tool has it open.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
