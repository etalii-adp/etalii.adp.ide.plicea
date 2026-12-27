# Jupyter Notebook Editor

An editor for Jupyter notebooks: a column of code, Markdown and raw cells with the outputs they were saved with, kept in the `.ipynb` file every notebook tool reads, and checked against the notebook format on every change.

![The Forecast error analysis notebook: Markdown with its formula, code with its run count, and the table and chart it gave](jupyter-notebook.png)

## What you can do

- Read a notebook as its author left it: Markdown with headings, lists, links, pictures and formulas, code coloured in the notebook's language, and every output it was saved with, from printed text and errors with their colours to tables, pictures and charts.
- Add a code, Markdown or raw cell from the Toolbox or with the keys Jupyter users know: A and B add a cell above or below, Enter starts typing in a cell and Escape stops, D D removes a cell and Z brings it back, Y, M and R make it code, Markdown or raw, J and K move between cells, Shift with an arrow chooses more, X, C and V cut, copy and paste them, Shift+M merges them and Ctrl+Shift+- splits one at the caret. Every key can be changed in the Keymap of Settings.
- Run the notebook with Python in the page, online and in the desktop program alike, with nothing to install: Ctrl+Enter runs the cells chosen or the one you type in, Shift+Enter runs it and goes to the next, Alt+Enter runs it and adds a cell below, and the line at the top runs every cell, interrupts and restarts Python. numpy, pandas and matplotlib are there, a cell reads the files beside the notebook, and each cell shows `[*]` while it waits or runs, its output as it comes, and how long it took. Run All stops at the first cell that fails, and Undo takes back what one cell's run wrote.
- Run it with Jupyter instead, with your own Python and its packages: click the kernel's name at the top, or choose Change Kernel, and pick a kernel of Jupyter on this computer, which the desktop program starts in the project's folder the first time it is needed and stops when it is no longer used (install it with `pip install jupyter_server ipykernel`), or of a Jupyter server whose address and token you enter in the editor's settings. The kernel you choose is remembered for you for each notebook, and is never written into the notebook. A notebook that names a kernel Jupyter on this computer has runs with it from the start.
- Move cells by dragging them by their handle or with Alt+Shift+Up and Alt+Shift+Down, fold a cell's input or outputs, and clear the outputs of one cell or of all.
- Jump to a part of the notebook from the list of its headings beside the cells.
- Change a cell's type, id, tags and other metadata in the Properties, and the notebook's title, authors, kernel and language.
- See everything the notebook format refuses, with the place it is at, in the Problems panel; an older notebook can be upgraded to the current format, and a notebook whose cells share an id can give each its own.
- Link a cell from anywhere in the project by its heading, and open the notebook at that cell.
- Let the agent read the notebook and add, change, move, split, merge and remove cells, set metadata and upgrade an older notebook, and work on a notebook together with others through Collaborate. The agent runs cells only when you turn on Let the agent run cells in the editor's settings, and only with Jupyter: what they said is written into the notebook as one step of Undo. Someone who joins your notebook through Collaborate sees what your runs wrote and runs nothing on your computer.
- Undo and Redo every change, whether it was typed, made from the Properties or made by the agent.

Nothing in a notebook runs when it is opened: the outputs shown are the ones it was saved with until you run a cell, and the pictures and tables of an output are shown without any of its scripts. What a cell writes into the files beside the notebook stays in the page, unless you turn on Let cells write files in the editor's settings.

## Where it got its ideas

The column of cells and its keys follow JupyterLab and the classic Jupyter Notebook, with the cell toolbar and outline of Visual Studio Code's notebooks, and the way an output's kinds are chosen follows nbconvert. What the notebook format allows is read from the notebook format's own schemas, as Jupyter checks a notebook itself.

## How it is kept

One `.ipynb` file, as Jupyter keeps it: the notebook format, version 4, with its cells, their sources and outputs, and its metadata, written as Jupyter writes it so a notebook saved here shows only the lines that changed.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
