# CSS language

Checks CSS files (`.css`) as you type. This tool shows nothing of its own and keeps no document: it gives the editor of every CSS file a language service that knows the properties, the values, the selectors and the at-rules of CSS, whichever tool has the file open.

![A CSS file open in its editor, with a property CSS does not know underlined and listed in Problems](css-language.png)

## What it does

- A rule that is not closed, a value that is missing and a semicolon that is missing are underlined in the text and listed in **Problems** while you type, with the file and the line, found by "CSS". A property CSS does not know, a rule that holds nothing and other things worth a look are listed as warnings. Rest the pointer on what is underlined to read what is wrong.
- Rest the pointer on a property, a value or a selector, or press Ctrl+Q, to read what it is for.
- The properties a rule may hold and the values a property takes are offered while you type and with Ctrl+Space; Enter or Tab puts the chosen one in.
- The status bar names the language of the file you look at. Its menu restarts the language service and opens these settings.
- The agent can ask what is wrong in a CSS file, what a property is for and what a place may hold.

## Settings

Open **Settings > Tools** and the row **CSS language**.

- **Check CSS files**: switched off, CSS files are not checked and get no help.
- **Color scheme**: the colors these files have in the text editor, from the color schemes of IntelliJ IDEA: Light in the light theme and Islands Dark in the dark one, unless you choose another. You change how an element looks, duplicate, rename or delete a scheme, take back what you changed, and import or export a scheme as an IntelliJ IDEA color scheme file (`.icls`). The colors hold with the checking switched off too.

## The language service

The language service is vscode-css-languageservice, the one Visual Studio Code uses for CSS. Microsoft publishes it under the MIT licence. It is part of Plicea and needs nothing beside it. It runs no code of the project and sends nothing anywhere.

## Where it runs

Everywhere Plicea does, the online version included: its language service is part of Plicea, and nothing is installed for it. It is loaded when the first CSS file is shown.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
