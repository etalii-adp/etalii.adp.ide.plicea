# YAML language

Checks YAML files (`.yaml`, `.yml`) as you type. This tool shows nothing of its own and keeps no document: it gives the editor of every YAML file a language service, whichever tool has the file open.

![A yaml file open in its editor, with a value its schema does not allow underlined and listed in Problems](yaml-language.png)

## What it does

- A file that is no YAML is underlined where it breaks and listed in **Problems** while you type, with the file and the line, found by "YAML". Rest the pointer on what is underlined to read what is wrong.
- A file that names a schema in a comment at its top is held to it: a key the schema does not allow, a value of the wrong type, a value that is none of those allowed and a key that is missing are underlined and listed too.
- Rest the pointer on a key, or press Ctrl+Q, to read what its schema says it is for.
- The keys a place may hold are offered while you type and with Ctrl+Space; Enter or Tab puts the chosen one in.
- The status bar names the language of the file you look at. Its menu restarts the language service and opens these settings.
- The agent can ask what is wrong in a YAML file, what a key is for and what a place may hold.

## The schema of a file

A file names its schema with the comment `# yaml-language-server: $schema=./meter.schema.json` (or `# $schema: ./meter.schema.json`) at the top of the file. The name is the path of a JSON Schema in the project, from the file's own folder, or the address of a schema.

- A schema that is a file of the project is used, with the schemas it refers to beside it.
- A schema that comes with Plicea, as those of its tools' settings, is used wherever Plicea runs.
- A schema on the internet is fetched only where you switched that on, and only by Plicea on your own computer. Until then the file is checked for its form only, and one line in Problems, at the place the file names the schema, says why.

## Settings

Open **Settings > Tools** and the row **YAML language**.

- **Check YAML files**: switched off, YAML files are not checked.
- **Fetch schemas from the internet**: switched on, a schema a file names at an https address is fetched from there, kept for ten minutes, and the file is held to it. It is off until you switch it on, and only you or the host instance set it: a project that names a schema never makes your computer ask for it by itself.
- **Color scheme**: the colors these files have in the text editor, from the color schemes of IntelliJ IDEA: Light in the light theme and Islands Dark in the dark one, unless you choose another. You change how an element looks, duplicate, rename or delete a scheme, take back what you changed, and import or export a scheme as an IntelliJ IDEA color scheme file (`.icls`). The colors hold with the checking switched off too.

## The language service

The language service reads a file with the yaml library, which Eemeli Aro publishes under the ISC licence, and holds it to its schema with vscode-json-languageservice, which microsoft publishes it under the MIT licence. Both are part of Plicea and need nothing beside them. It runs no code of the project and sends nothing anywhere; it asks the internet only for a schema a file names, where the setting allows that.

## Where it runs

Everywhere Plicea does, the online version included: its language service is part of Plicea, and nothing is installed for it. Schemas of the internet are fetched by Plicea on your own computer alone.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
