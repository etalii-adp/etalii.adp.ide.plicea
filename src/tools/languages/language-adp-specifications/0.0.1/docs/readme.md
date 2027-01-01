# ADP languages

Checks the specifications and definitions of ADP tools as you type. It shows nothing of its own and keeps no document: it gives the editor of every file of one of ADP's languages a language service that is part of Plicea, so it works wherever Plicea does, the online version included, and nothing is installed.

![A definition of a designer with a value its language does not take, underlined and listed in Problems](adp-specifications-language.png)

## The files it serves

| File | What it is | Language |
| --- | --- | --- |
| `.dis` | The specification of a diagram type, written by a tool engineer | DISL, the Diagram Specification Language |
| `.did` | A diagram a user created of a diagram type | DID, the Diagram Definition Language |
| `.des` | The specification of a designer type | DESL, the Designer Specification Language |
| `.ded` | A designer document a user created of a designer type | DED, the Designer Definition Language |
| `.fbl` | A format binding: how a tool reads and writes a model that lives in another tool's file | FBL, the Format Binding Language |

The languages themselves are described at [akmeon.net](https://akmeon.net/).

## What it does

- A file is held to the JSON Schema its language publishes. What does not fit is underlined in the text and listed in **Problems** while you type, with the file and the line, and found by "ADP languages". Rest the pointer on what is underlined to read what is wrong.
- A file another tool keeps under a name of its own, such as `plan.procedure.ded` of a validation procedure, is left to that tool, unless the file says itself that it is of one of these languages.
- Rest the pointer on a key, or press Ctrl+Q, to read what its language says it is for.
- The keys a place may hold, and the values a key takes, are offered while you type and with Ctrl+Space; Enter or Tab puts the chosen one in.
- A file may name its schema in `$schema`, at the address its language publishes it; it is held to the schema Plicea carries either way, so nothing is asked of the internet.
- The status bar names the language of the file you look at. Its menu says how the language service is and opens these settings.
- The agent can ask what is wrong in a file, what a key is and what a place may hold.

It checks what the schema of a language says. What a language asks beyond its schema, as that every name a specification refers to exists, is not checked here.

## Settings

Open **Settings > Tools** and the row **ADP languages**.

- **Check ADP specifications and definitions**: switched off, these files are not checked.
- **Color scheme**: the colors these files have in the text editor, from the color schemes of IntelliJ IDEA: Light in the light theme and Islands Dark in the dark one, unless you choose another. You change how an element looks, duplicate, rename or delete a scheme, take back what you changed, and import or export a scheme as an IntelliJ IDEA color scheme file (`.icls`). The colors hold with the checking switched off too.

## The language service

The language service is Plicea's own: it holds a file to the JSON Schema ADP publishes for its language, under the Apache License 2.0, with vscode-json-languageservice beneath it, which Microsoft publishes under the MIT license. It is part of Plicea and needs nothing beside it. It runs no code of the project and sends nothing anywhere. It checks the form of a file, and not what only a tool that reads it can tell.

## Where it runs

Everywhere Plicea runs: in the online version and as a program on a computer.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
