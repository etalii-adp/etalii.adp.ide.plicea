# Languages

The help of a language in the IDE: what a language service finds wrong in the files of a project, listed in the Problems as you type, and what it knows of a place in a file.

![A Python file in the editor: the Problems list what the language service found in it, and the status bar names the language](languages.png)

## What you can do

- See what a language service found in a file of its language in the Problems window, each finding at its file, line and column, with the language that found it beside it. What you put right goes from the list as you type, and what a change does to the other files you have open shows there a moment later: a name you change in one file is marked in the open files that use it.
- Rely on it without setting anything up for each file: a language tool serves every file of its language in a project, wherever the file is, and its language service starts when the first of them is shown.
- Put a finding right where its language service offers a way: Show Context Actions (Alt+Enter, or the first line of the right-click menu of the text) lists the ways for the place of the cursor and applies the one you choose as one step of the history.
- Leave it alone: a language service that nobody asked anything for ten minutes is ended, keeps what it found in the Problems, and starts again when it is next needed. One that ends by itself is started again, three times at most; after that the Problems say why it stopped, with the error the language service gave.
- Switch a language off in Settings > Tools, in the row of its tool. What it found leaves the Problems with it.
- See in the status bar how the language of the file you look at is: starting, not installed, switched off or stopped. Its menu says why, restarts the language service and opens the settings of its tool.
- Install a language service that is a program from Settings > Tools, where its tool offers that: the row of the tool names the program, its publisher, its version, its licence, its size and the host it comes from beside **Download and install**. The download shows how far it is and can be cancelled, is held to the checksum its publisher gave, and is installed in Plicea's own data folder, for Plicea alone. **Remove** takes it away again.
- Let the agent ask too. The agent you set in Settings > Agent asks what a language service found in a file or under a folder, how the service is, what it knows of a name, where a name is defined and where it is used, lists the ways to put a place right and applies one.

This tool knows no language itself. Which files a language has, and where its language service comes from, is said by the language's own tool; this tool keeps the language services running, speaks with them, and shows what they say the same way for every language.

## Where it got its ideas

A language service that is a program is spoken to in the [Language Server Protocol](https://microsoft.github.io/language-server-protocol/), which Microsoft made for Visual Studio Code and many editors and languages share.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
