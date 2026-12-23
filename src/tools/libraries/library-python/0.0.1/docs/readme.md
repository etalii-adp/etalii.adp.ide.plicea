# Python

What Plicea's Python tools share: `pyproject.toml` files read and changed in place, the programs of a project, the tests a Python file holds, and installing, compiling, testing, running and debugging with the Python of your computer.

![A Python solution in its designer, read and changed through this library](code-python-solution.png)

## What you can do

- Read a workspace's members and a project's fields, dependencies and programs, each with the line it is written on, and what is wrong in them.
- Change one of them where it is written, in the way it is written, with the comments, the order and the line endings of the file kept.
- Find the programs of a project and the tests of its Python files before anything is run.
- Install into a virtual environment with uv or pip, compile, check the types with mypy where a project sets it up, test with pytest, run, and debug with debugpy, with what each found read back.

## Settings

Settings > Tools > Python holds what every Python tool installs, compiles, tests, runs and debugs with.

| Setting | What it says |
| --- | --- |
| Python program | Where Python is, by its path or that of its folder. Left empty, it is looked for on the PATH. The version that is found is shown below the field |
| Projects run in | A virtual environment in the folder of the project or the workspace (`.venv`), made where there is none, or the Python program itself |
| Installs with | uv where it is found and pip otherwise, or always one of the two |
| Environment variables | Added to the environment of every install, compiling, test and run |

The program and the variables are set by you or the host instance alone, never by a project or a workspace, and the variables are kept as plain text.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
