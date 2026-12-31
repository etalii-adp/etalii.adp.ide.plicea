# SQL language

Checks SQL files (`.sql`) as you type. This tool shows nothing of its own and keeps no document: it gives the editor of every SQL file a language service, whichever tool has the file open.

![The Peak load by feeder query, highlighted, with what may stand at the cursor offered under it](query.png)

## What it does

- A statement that cannot be read by its dialect is underlined in the text and listed in **Problems** while you type, with the file and the line, found by "SQL".
- What may stand at the cursor is offered while you type and with Ctrl+Space: the columns of a table by its name or its alias, tables and views, functions, and the keywords that may stand there. Enter or Tab puts the chosen one in.
- Rest the pointer on a function, a table or a column to read what it is, or press Ctrl+Q.
- The status bar names the language of the file you look at. Its menu restarts the language service and opens these settings.
- The agent can ask what is wrong in an SQL file, what a name is and what a place may hold.

## The schema

Put a file named `schema.sql` in the folder of the query, or in any folder above it, with `create table` and `create view` statements. The nearest one is used. The columns are offered with their types. Without it, the columns offered are those the query itself uses of a table; a table that is not known is never called a mistake.

## Settings

Open **Settings > Tools** and the row **SQL language**.

- **Check SQL files**: switched off, SQL files are not checked and get no help.
- **Dialect**: PostgreSQL (the default), MySQL, Trino, Spark, Flink, Hive, Impala or standard SQL. One file says its own dialect in its first line: `-- dialect: mysql`.
- **Color scheme**: the colors these files have in the text editor, from the color schemes of IntelliJ IDEA: Light in the light theme and Islands Dark in the dark one, unless you choose another. You change how an element looks, duplicate, rename or delete a scheme, take back what you changed, and import or export a scheme as an IntelliJ IDEA color scheme file (`.icls`). The colors hold with the checking switched off too.

## The language service

The language service is dt-sql-parser, which DTStack publishes under the MIT license. It knows the grammar of each dialect; it does not know which functions a database has, so a function that does not exist is not found. It is part of Plicea and needs nothing beside it. It connects to no database, runs no query and sends nothing anywhere.

## Where it runs

Everywhere Plicea does, the online version included: nothing is installed for it. It is loaded when the first SQL file is shown.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
