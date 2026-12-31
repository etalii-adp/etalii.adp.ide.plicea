# Agent behavior modeling

The instructions of an AI agent as a behavior tree: what it does in order, what it tries when something fails, what it retries, where it checks, asks a person or hands work to another agent. The tree is the bulleted list under the heading Behavior of the agent's own Markdown file, so the agent reads exactly what the diagram shows, and everything else in the file stays as it was written.

![A bug fixer's behavior: reproduce, find the cause, fix, and ask before it opens a pull request](agent-behavior-modelling.png)

## What you can do

- Add nodes from the toolbox, by dropping them under the node above, or from the context menu: composites (Do in order, Try in order, Do at the same time), decorators (Retry up to N times, Repeat until, Only if, Ask approval) and leaves (Check, Do, Ask, Delegate).
- Change a node's kind, label, attempts and notes in Properties, rename it in place with F2, and write its notes in a dialog of their own.
- Move a node under another by dragging it there, by drawing a line from its new parent, from the context menu, or one place earlier or later with Alt+Shift+Left and Right; Arrange Diagram lays the tree out again.
- See in Problems what is wrong in the tree, such as an item without a keyword, a leaf with children or a Retry without attempts.
- Link a node to the same thing in another document.
- Put notes in Markdown beside the diagram, from the Toolbox or its menu, in a color of your own.
- Import a whole behavior, and let the agent add, move and change nodes and arrange the diagram.
- Work on the model together with others through Collaborate.

## How it is kept

One `.behavior.md` Markdown file, the same file the standalone IDE's Agent behavior modeling diagram reads, and beside it an `.adp` registration that keeps where nodes were dragged to.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
