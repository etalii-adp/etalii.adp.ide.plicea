# HTML language

Helps with HTML files (`.html`, `.htm`) as you type. This tool shows nothing of its own and keeps no document: it gives every HTML file that is open as text a language service that knows the elements and the attributes of HTML. The HTML document tool keeps its own form of the page; this is the help of its text.

![An HTML file open as text, with a tag that closes nothing underlined and listed in Problems](html-language.png)

## What it does

- A closing tag that closes no element that is open is underlined in the text and listed in **Problems** while you type, with the file and the line, found by "HTML". An element that is opened and never closed is listed as a warning, unless HTML lets its closing tag be left out, as of a paragraph or a list item. Rest the pointer on what is underlined to read what is wrong.
- Rest the pointer on an element or an attribute, or press Ctrl+Q, to read what it is for.
- The elements a place may hold, the attributes of an element and the values of an attribute are offered while you type and with Ctrl+Space; Enter or Tab puts the chosen one in.
- The status bar names the language of the file you look at. Its menu restarts the language service and opens these settings.
- The agent can ask what is wrong in an HTML file, what an element or an attribute is for and what a place may hold.

Style sheets and scripts written inside an HTML file are not checked.

## Settings

Open **Settings > Tools** and the row **HTML language**.

- **Help with HTML files**: switched off, HTML files get no help and are not checked.
- **Color scheme**: the colors these files have in the text editor, from the color schemes of IntelliJ IDEA: Light in the light theme and Islands Dark in the dark one, unless you choose another. You change how an element looks, duplicate, rename or delete a scheme, take back what you changed, and import or export a scheme as an IntelliJ IDEA color scheme file (`.icls`). The colors hold with the checking switched off too.

## The language service

The language service is vscode-html-languageservice, the one Visual Studio Code uses for HTML, with a check of the tags that is Plicea's own. Microsoft publishes it under the MIT licence. It is part of Plicea and needs nothing beside it. It runs no code of the project, sends nothing anywhere, and does not check the styles and scripts inside a page.

## Where it runs

Everywhere Plicea does, the online version included: its language service is part of Plicea, and nothing is installed for it. It is loaded when the first HTML file is shown as text.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
