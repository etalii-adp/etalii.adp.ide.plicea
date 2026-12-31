# SPARQL language

Checks SPARQL files (`.rq` and `.sparql`) as you type. This tool shows nothing of its own and keeps no document: it gives the editor of every SPARQL file a language service, whichever tool has the file open.

![The Overloaded transformers query, highlighted, with what may stand at the cursor offered under it](sparql-query.png)

## What it does

- A query that cannot be read and a prefix that was never declared are underlined in the text and listed in **Problems** while you type, with the file and the line, found by "SPARQL". A prefix that is declared and not used is listed as a warning.
- What may stand at the cursor is offered while you type and with Ctrl+Space: keywords with their pattern, the variables of the query, functions and aggregates. Enter or Tab puts the chosen one in.
- Rest the pointer on a keyword to read what it does, or press Ctrl+Q.
- Find where a variable is used, and rename it in the whole query.
- The status bar names the language of the file you look at. Its menu restarts the language service and opens these settings.
- The agent can ask what is wrong in a SPARQL file, what a name is and what a place may hold.

## Settings

Open **Settings > Tools** and the row **SPARQL language**.

- **Check SPARQL files**: switched off, SPARQL files are not checked and get no help.
- **Color scheme**: the colors these files have in the text editor, from the color schemes of IntelliJ IDEA: Light in the light theme and Islands Dark in the dark one, unless you choose another. You change how an element looks, duplicate, rename or delete a scheme, take back what you changed, and import or export a scheme as an IntelliJ IDEA color scheme file (`.icls`). The colors hold with the checking switched off too.

## The language service

The language service is Qlue-ls, published under the MIT license. Plicea tells it of no SPARQL endpoint, so it does not offer the classes and properties of a dataset. It is part of Plicea and needs nothing beside it. It connects to no database, runs no query and sends nothing anywhere.

## Where it runs

Everywhere Plicea does, the online version included: nothing is installed for it. It is loaded when the first SPARQL file is shown.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
