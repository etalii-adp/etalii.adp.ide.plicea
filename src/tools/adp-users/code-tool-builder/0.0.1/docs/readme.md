# Tool builder

Tool builder makes a tool of your own for Plicea, or a new version of one that is there, together with the agent.

![The Tool builder with what a recipe book is and applies to at the left, and its code, its tests and its files at the right](code-tool-builder.png)

A tool is described in one file, `<toolname>.adpt`, in YAML. Its code stands beside that file, in `<tool>/<version>/`, and is part of your project, so it is kept in Git, reviewed and changed as any other file.

## Make a tool

1. Add a Tool builder to a folder and give it the name of your tool.
2. Say what the tool is: its name, its id, its version, what it is for, and whether it is a diagram, a designer, an editor or none of these.
3. Say what it is applied to: files by how their names end, folders, items of other tools, or nothing for a library.
4. Press Start Code. You get a whole tool that works, with undo and redo, the Toolbox, Properties, sharing, functions for the agent, tests, an example and a readme.
5. Ask the agent for what the tool should do. It reads how a tool is written, finds what it can call in Plicea, writes the code, checks it, runs its tests and puts mistakes right.
6. Press Load. The tool runs in your open Plicea at once, without a restart. Change the code and press Load Again to see the difference.

## Use other tools and libraries

Made With lists the tools and libraries its code may call, each with the versions that fit. Drag one from the Toolbox, or add it by its id. Choose one to see in Properties what it is for and to change its versions. A tool that is built in the same project can be used by another one too.

## Begin with a tool that is there

- Copy a Tool takes the code of a tool Plicea comes with. As a tool of its own it gets your name, your id and your files, and stands beside the one it was made of. As a new version it runs in the place of the one Plicea comes with, until you unload it.
- New Version copies the code of your own tool to a next version, and leaves the one before as it is.

## See whether it works

- Check holds the code against Plicea itself. Each mistake is in the Problems, and opens the file at its line.
- Run Tests runs the tests of the tool and opens every file under `examples/` with it.
- Try Out opens a new item without its page, and says what is read, written and found step by step.

## With the agent, and together

The agent can do everything you can do here. It also has a guide to writing a tool, can search everything the code of a tool can call, and can read how the tools of Plicea are written. With Collaborate others change the description of the tool with you, and items made with your tool can be shared too: a guest is asked first, and your tool then runs in their browser.

You decide whether code runs: before the first test or load you are asked whether you trust the project. The agent cannot answer that for you.

## What it does not do

- The online version checks and builds a tool, and does not run it. Tests, Try Out and Load need Plicea on your own computer.
- A tool that is loaded is there in every project of your Plicea until you unload it, and runs with your rights on your computer.
- The code uses what Plicea has: other packages of npm cannot be added.
- A copy of a tool comes without its tests and its pictures.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
