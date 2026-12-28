# Task tool

A command-line tool that keeps a list of tasks in a file.

```
uv run task-tool add "Call the plumber" --due 2030-05-01
uv run task-tool list
uv run task-tool done 1
```

It needs [uv](https://docs.astral.sh/uv), which brings Python where it is not there. The tasks are in `tasks.json` in the folder it runs in; `--file` names another. Test it with `uv run pytest`.

`packages/task-tool-core` holds the list and its rules, and `packages/task-tool` the commands. A new command is a function in `commands.py` and its line in `parser`.
