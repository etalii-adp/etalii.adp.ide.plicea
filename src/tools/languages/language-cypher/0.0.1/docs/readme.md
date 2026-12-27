# Cypher language

Checks Cypher files (`.cypher` and `.cyp`) as you type. This tool shows nothing of its own and keeps no document: it gives the editor of every Cypher file a language service, whichever tool has the file open.

![The Customers behind a substation query, highlighted, with what may stand at the cursor offered under it](cypher-query.png)

## What it does

- A statement that cannot be read and a variable that was never defined are underlined in the text and listed in **Problems** while you type, with the file and the line, found by "Cypher".
- What may stand at the cursor is offered while you type and with Ctrl+Space: keywords, the functions of Neo4j, the variables, and the labels, relationship types and properties the text uses elsewhere. Enter or Tab puts the chosen one in.
- Rest the pointer on a function to read its signature and what it does, or press Ctrl+Q.
- The status bar names the language of the file you look at. Its menu restarts the language service and opens these settings.
- The agent can ask what is wrong in a Cypher file, what a name is and what a place may hold.

## Settings

Open **Settings > Tools** and the row **Cypher language**.

- **Check Cypher files**: switched off, Cypher files are not checked and get no help.
- **Color scheme**: the colors these files have in the text editor, from the color schemes of IntelliJ IDEA: Light in the light theme and Islands Dark in the dark one, unless you choose another. You change how an element looks, duplicate, rename or delete a scheme, take back what you changed, and import or export a scheme as an IntelliJ IDEA color scheme file (`.icls`). The colors hold with the checking switched off too.

## The language service

The language service is the language support Neo4j publishes under the Apache License 2.0. Plicea connects it to no database, so it does not know the labels of yours. It is part of Plicea and needs nothing beside it. It connects to no database, runs no query and sends nothing anywhere.

## Where it runs

Everywhere Plicea does, the online version included: nothing is installed for it. It is loaded when the first Cypher file is shown.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
