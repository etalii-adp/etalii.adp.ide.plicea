# Python Project

A designer for Python projects: the `pyproject.toml` of one project, a library, an application or both, and the folder it is in. The project is shown in the hierarchy wherever it sits, with the files and folders of its folder under it, and opens in a designer of its fields, its dependencies and its programs.

![The web application of the Load Forecast Studio on the Dependencies page of the designer](code-python-project.png)

## What you can do

- Set the project's name, version, description, versions of Python, readme and licence on the Project page.
- Add, change and remove its dependencies on the Dependencies page: from the package index by their versions, from the workspace, from a folder, from a git repository or from an address, each with its extras, and move one between what it needs to run, an extra and a group such as dev.
- Add, change and remove the programs it installs, each with the function it calls, on the Programs page.
- Install and compile it, run its programs with their parameters, debug them and stop what runs from the bar at the top or from the run configurations in the title bar, and read what they wrote in the Console window. This needs Plicea on your own computer with [Python](https://www.python.org/downloads/) installed.
- Stop a program at a breakpoint beside a line of a Python file, look at its call stack and its variables, and go on step by step in the Debug window.
- See what the pyproject.toml says wrong, a dependency whose folder holds no project, and a readme that is not there, in the Problems panel.
- Edit the file as text whenever you like: the designer changes only what you change and keeps the comments, the order and the line endings of the rest.
- Let the agent read the project and change its fields, dependencies and programs, install, compile, list and run its tests, run and debug it, and work on it together with others through Collaborate.

## Where it got its ideas

The pages follow the pyproject.toml of the Python Packaging User Guide; the bar and the run configurations follow JetBrains PyCharm.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
