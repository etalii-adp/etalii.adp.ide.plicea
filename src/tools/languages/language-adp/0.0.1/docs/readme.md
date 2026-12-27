# ADP settings language

Checks `.adp` files as you type. An `.adp` file is where Plicea keeps what an element is and how a folder shows: its name, its kind, its children, and what its kind keeps beside those. This tool shows nothing of its own and keeps no document: it gives the editor of every `.adp` file that is open as text a language service that knows what each kind keeps.

![An .adp file open as text, with a key its kind does not keep listed in Problems](adp-language.png)

## What it does

- A key the kind does not keep, a value of the wrong type, a value that is none of those allowed and a key that is missing are underlined in the text and listed in **Problems** while you type, with the file and the line, found by "ADP settings". Rest the pointer on what is underlined to read what is wrong.
- A file that is no YAML is listed with the line it breaks on.
- Rest the pointer on a key, or press Ctrl+Q, to read what it is for.
- The keys a place may hold are offered while you type and with Ctrl+Space; Enter or Tab puts the chosen one in.
- The status bar names the language of the file you look at. Its menu restarts the language service and opens these settings.
- The agent can ask what is wrong in an `.adp` file, what a key is for and what a place may hold.

A file is held to the settings of the kind its `kind` line names, as the tool of that kind says them, and a person's own `.user.adp` to what Plicea keeps there. A file that names no kind, or a kind no tool of the project has, is not checked: some tools keep a file of another form under the same ending.

## Settings

Open **Settings > Tools** and the row **ADP settings language**.

- **Check .adp files**: switched off, `.adp` files are not checked.
- **Color scheme**: the colors these files have in the text editor, from the color schemes of IntelliJ IDEA: Light in the light theme and Islands Dark in the dark one, unless you choose another. You change how an element looks, duplicate, rename or delete a scheme, take back what you changed, and import or export a scheme as an IntelliJ IDEA color scheme file (`.icls`). The colors hold with the checking switched off too.

## The language service

The language service is Plicea's own: it holds a file to the schema of what Plicea and its tools keep in it, with vscode-json-languageservice and the yaml library beneath it, which Microsoft publishes under the MIT licence and Eemeli Aro under the ISC licence. It is part of Plicea and needs nothing beside it. It runs no code of the project and sends nothing anywhere.

## Where it runs

Everywhere Plicea does, the online version included: its language service is part of Plicea, and nothing is installed for it.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
