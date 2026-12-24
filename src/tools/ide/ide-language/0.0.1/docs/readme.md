# Languages

The help of a language in the IDE: what a language service finds wrong in the files of a project, listed in the Problems as you type, and what it knows of a place in a file.

![A drawing of how a language tool, the Languages tool and the Problems work together, with two findings as the Problems list them](languages.png)

## What you can do

- See what a language service found in a file of its language in the Problems window, each finding at its file, line and column, with the language that found it beside it. What you put right goes from the list as you type.
- Rely on it without setting anything up for each file: a language tool serves every file of its language in a project, wherever the file is, and its language service starts when the first of them is shown.
- Leave it alone: a language service that nobody asked anything for ten minutes is ended, keeps what it found in the Problems, and starts again when it is next needed. One that ends by itself is started again, three times at most; after that the Problems say why it stopped.
- Switch a language off in Settings > Tools, in the row of its tool. What it found leaves the Problems with it.
- Let the agent ask too. The agent you set in Settings > Agent asks what a language service found in a file or under a folder, how the service is, what it knows of a name, where a name is defined and where it is used.

This tool knows no language itself. Which files a language has, and where its language service comes from, is said by the language's own tool; this tool keeps the language services running, speaks with them, and shows what they say the same way for every language.

## Where it got its ideas

A language service that is a program is spoken to in the [Language Server Protocol](https://microsoft.github.io/language-server-protocol/), which Microsoft made for Visual Studio Code and many editors and languages share.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
