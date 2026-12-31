# Dependencies

What Plicea's tools for dependency injection share: the diagram of which type answers for which service, what each takes and how long it lives, the compositions a program can choose between, and the file that keeps it. The tools for C#, TypeScript, Python and Rust each read the code of their language and hand it to this library.

![The dependencies of a C# program, drawn by this library](code-dotnet-dependencies.png)

## What you can do

- Show a program by its services, its types, or both, with the levels at the right of the bar above the diagram and Refresh as the last button there.
- Choose between the compositions of a program with its switches, and see dimmed what is not used together. Without Show what is not used, only what is used is left, laid out closer together.
- Open the legend with the small icon in the corner of the canvas.
- Move the cards: where they stand is kept for each level, and apart for the picture with only what is used.
- Read what is wrong in the Problems window: what is missing, what lives longer than what it holds, and what needs itself.

## With the agent

The agent reads how the program is composed. Of the diagram it says where each card stands, moves cards, arranges them automatically again and refreshes it from the source, each a change that Undo takes back.

## The file

The diagram of a folder is `.dependencies.adp` in that folder, and that of a file is named after it: `Program.dependencies.adp` for `Program.cs`. It is YAML with a line for each thing that was read, so that a change of the program is a small change of the file. Reading the code again replaces what was read and leaves the cards where you put them.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
