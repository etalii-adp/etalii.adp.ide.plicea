# Query languages library

What the languages of data queries share. It shows nothing of its own and keeps no document: the SQL, GraphQL, SPARQL, Cypher, KQL and PromQL languages use it.

![An SQL query with the columns of its schema offered at the cursor](query.png)

## What it does

- Finds the schema a query is about: the file with the name its language keeps for it, such as `schema.sql`, in the folder of the query or the nearest folder above it.
- Hands the text of a query, the place in it and its schema to the language service of its language, which answers beside the page so that typing never waits.
- Colors a query in the text editor with the color schemes of IntelliJ IDEA: its keywords, functions, types, names and texts, and what a language has alone.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
