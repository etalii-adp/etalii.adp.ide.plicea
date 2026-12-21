# Debug

The Debug window of the IDE: breakpoints beside the lines of a file, and the program that stopped at one, its call stack and its variables, stepped line by line.

![The Debug window with a .NET program stopped at a breakpoint, its call stack and its local variables](debug.png)

## What you can do

- Set a breakpoint by clicking beside a line number of a file whose programs a tool debugs, such as a C# file of a .NET project, and take it away with another click. A red dot marks it; a hollow one says the program that is debugged cannot stop there.
- Start a program to be debugged from the tool that runs it, such as Debug in the run configurations of the title bar. The tool says which debugger runs and how the program starts; the Debug window shows it.
- See where the program stopped: its file opens at that line, which is marked, and the call stack lists the frames that led there. Choose a frame to see its variables and its line.
- Open the variables of the chosen frame, and the members of each one, in the Variables tree.
- Resume, pause, step over, step into and step out from the bar, and stop the program.
- Read what the program wrote on the Console tab, and list, open and remove every breakpoint of the project on the Breakpoints tab.
- Keep your breakpoints for each project in this browser: they are yours, never written into the project's files.

## Where it got its ideas

The window follows the Debug tool window of JetBrains IDEs, and the breakpoints beside the line numbers follow their editors' gutter.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
