# KQL language

Checks KQL files (`.kql` and `.csl`) as you type. This tool shows nothing of its own and keeps no document: it gives the editor of every KQL file a language service, whichever tool has the file open.

![The Late pipelines query, highlighted, with what may stand at the cursor offered under it](kql-query.png)

## What it does

- A query that cannot be read, or that names what is not there, is underlined in the text and listed in **Problems** while you type, with the file and the line, found by "KQL".
- What may stand at the cursor is offered while you type and with Ctrl+Space: operators, functions, tables and columns. Enter or Tab puts the chosen one in.
- Rest the pointer on a column or a function to read its type, or press Ctrl+Q.
- The status bar names the language of the file you look at. Its menu restarts the language service and opens these settings.
- The agent can ask what is wrong in a KQL file, what a name is and what a place may hold.

## The schema

Put a file named `schema.kql` in the folder of the query, or in any folder above it, with `.create table` commands, such as `.create table Readings (at: datetime, load: real)`. The nearest one is used. A table or a column it does not have is found then. Without it, a table that is not known is no mistake.

## Settings

Open **Settings > Tools** and the row **KQL language**.

- **Check KQL files**: switched off, KQL files are not checked and get no help.
- **Color scheme**: the colors these files have in the text editor, from the color schemes of IntelliJ IDEA: Light in the light theme and Islands Dark in the dark one, unless you choose another. You change how an element looks, duplicate, rename or delete a scheme, take back what you changed, and import or export a scheme as an IntelliJ IDEA color scheme file (`.icls`). The colors hold with the checking switched off too.

## The language service

The language service is the Kusto language service Microsoft publishes under the MIT license, as used for Azure Data Explorer. It is part of Plicea and needs nothing beside it. It connects to no database, runs no query and sends nothing anywhere.

## Where it runs

Everywhere Plicea does, the online version included: nothing is installed for it. It is loaded when the first KQL file is shown.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
