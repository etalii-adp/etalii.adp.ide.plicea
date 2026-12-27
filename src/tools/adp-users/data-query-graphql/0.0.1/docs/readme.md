# GraphQL query

An editor for a GraphQL query, mutation, subscription or schema of a solution, checked and completed as you type.

![The Open outages by region query, highlighted, with what may stand at the cursor offered under it](graphql-query.png)

## What you can do

- Write and change a query with its highlighting. A query that cannot be read, or that asks what the schema does not have, is underlined and listed in **Problems**, with the line.
- Press Ctrl+Space, or type on, to be offered the fields of a type, arguments, the values of an enum, types and directives.
- Rest the pointer on a field, an argument or a type to read what the schema says of it, or press Ctrl+Q.
- Write a query together in a collaboration, or have the agent read and change it.

A query is checked and completed, not run: this tool connects to no database.

## The schema

Put a file named `schema.graphql` in the folder of the query, or in any folder above it, with the types of the API, as `schema.graphql` or `schema.graphqls`. The nearest one is used. A field, an argument or a type the schema does not have is found then. Without it, a query is checked for its form only.

## How it is kept

One `.graphql` file; a `.graphqls` file is opened as well.

The help while you type comes from the **GraphQL language** tool, which serves every such file, whichever tool has it open.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
