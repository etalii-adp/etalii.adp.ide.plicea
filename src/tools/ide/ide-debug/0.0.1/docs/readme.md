# Debug

The Debug window of the IDE: breakpoints beside the lines of a file, and the program that stopped at one, its call stack and its variables, stepped line by line.

![The Debug window with a .NET program stopped at a breakpoint, its call stack and its local variables](debug.png)

## What you can do

- Set a breakpoint by clicking beside a line number of a file whose programs a tool debugs, such as a C# file of a .NET project or a TypeScript or JavaScript file of a Node.js package, and take it away with another click. A red dot marks it; a hollow one says the program that is debugged cannot stop there.
- Start a program to be debugged from the tool that runs it, such as Debug in the run configurations of the title bar. The tool says which debugger runs and how the program starts; the Debug window shows it.
- See where the program stopped: its file opens at that line, which is marked, and the call stack lists the frames that led there. Choose a frame to see its variables and its line.
- Open the variables of the chosen frame, and the members of each one, in the Variables tree.
- Resume, pause, step over, step into and step out from the bar, and stop the program.
- Read what the program writes in the Console window, which opens beside this one, and list, open and remove every breakpoint of the project on the Breakpoints tab.
- Keep your breakpoints for each project in this browser: they are yours, never written into the project's files.
- Let the agent debug too. The agent you set in Settings > Agent starts a program with breakpoints of its own, waits for it to stop, reads the line, the call stack and the variables there, evaluates expressions, steps, continues and stops it, as you do in this window. It also builds a project, runs its tests and runs its program, and is told what each came to. Its sessions are its own: they do not take over this window.

The window and its button are there while a tool that debugs programs is on, such as the .NET, Node.js or Python project tools. Switch the last of them off in Settings > Tools and the window goes; switch one on and it is back.

## Where it got its ideas

The window follows the Debug tool window of JetBrains IDEs, and the breakpoints beside the line numbers follow their editors' gutter.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
