# Console

The Console window of the IDE: what every build, test run, installation, analysis and program writes, each in a tab of its own.

![The Console window with the output of a build beside that of a program that runs](console.png)

## What you can do

- Follow what you build, test, install, analyse, run or debug as it is written, whichever tool does it. The window opens by itself when you start something.
- Keep several outputs next to each other. Everything you do to an item has a tab, such as "Atlas.Grid: Build" and "Atlas.Grid: Tests"; doing the same again takes its tab again.
- See two outputs at once: choose Split and Move Right in the menu of a tab, and Unsplit to join them again.
- Pin a tab to keep what it shows. The next run then gets a tab of its own.
- Do it again, or stop it, from the bar beside the output. Closing the tab of something that still runs asks whether to stop it.
- Open the file a line names, at that line, by clicking it.
- Break long lines or not, jump to the end and stay there while more is written, and clear what is shown.
- Follow what the agent runs too. It shows in a tab without taking the place of what you are reading, and the agent can read what a build or a program of yours wrote.
- In a collaboration, a guest reads here what the .NET Sonar analysis of the host writes. Other outputs of the host's computer are not shown to guests.

The window and its button are there while a tool that builds, tests or runs something is on, such as the .NET, Node.js, Rust or Python project tools. The last 4,000 lines of an output are kept.

## Where it got its ideas

The window follows the Run tool window of JetBrains IDEs, with its tabs, pinned tabs, splits and links to files.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
