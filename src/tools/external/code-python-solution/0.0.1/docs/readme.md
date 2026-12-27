# Python Solution

A designer for Python solutions: the root `pyproject.toml` of a uv workspace, which holds the projects of a Python solution, shown in the hierarchy with the folder it is in and opened in a designer of its members and its dependencies.

![The Load Forecast Studio on the Members page of the designer](code-python-solution.png)

## What you can do

- See the projects of the workspace, each with its name, version and the folder it is in, and open one from its line, on the Members page.
- Add a project of the hierarchy to the workspace, or a folder pattern such as `packages/*`, and take one out again.
- Set the packages whoever works on it has, such as pytest and mypy, with their versions, on the Dependencies page.
- Install every project into one virtual environment, with uv where it is there and with pip otherwise, from the bar at the top. This needs Plicea on your own computer with [Python](https://www.python.org/downloads/) installed.
- Compile every project, which finds what cannot run and, where the project sets mypy up, what its types say is wrong, without running anything.
- Run any program of the projects with its parameters, or debug it, from the bar or from the run configurations in the title bar, stop what runs, and read what it wrote in the Console window. A breakpoint set beside a line of a Python file stops the program there, with its call stack and its variables in the Debug window.
- See what the pyproject.toml says wrong, a member without a pyproject.toml, and what compiling finds wrong, in the Problems panel; an error of the code opens its file.
- Edit the file as text whenever you like: the designer changes only what you change and keeps the comments, the order and the line endings of the rest.
- Let the agent read the solution and change its members and its packages, install, compile, list and run its tests, run and debug it, and work on a solution together with others through Collaborate.

## Where it got its ideas

The pages follow uv's workspaces; the bar and the run configurations follow JetBrains PyCharm.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
