# Python dependencies

A Dependencies view for Python: a diagram of how a program is put together with dependency injection, with which class answers for which interface, what each of them takes, how long it lives, and which of them are never used together.

It is a tool you add where you want to see it: choose Add Tool > Python dependencies in the context menu of a folder, a Python solution, a Python project or a Python file, and the item shows Dependencies beside its other views. Remove Tool takes it away again.

![The dependencies of the Reading collector, with one of its commands chosen](code-python-dependencies.png)

## What you can do

- See the hierarchy from the start of the program down: each arrow says whether something is taken by a constructor or a property.
- Look at it by Protocols, by Classes, or by Both, where each protocol or abstract class stands around the classes that answer for it.
- Choose what the program itself chooses: where its composition depends on a condition, such as a `match` over a command, an environment variable or a setting of pydantic, that condition is one of the options in the header beside the levels, and what is not in use with your choice is dimmed. A condition is offered only where the code itself names every value it compares with.
- Read how long each class lives: Singleton, Scoped, Transient, or Unknown where the code does not say it.
- Find what does not fit in the Problems window: something that is taken and registered nowhere, a singleton that holds on to something scoped, and classes that need each other in a circle, each with the choices it goes wrong in.
- Put notes in Markdown beside the cards, in a color of your own, from the Toolbox or the menu of the diagram. They stay when the source is read again.
- Press Refresh, at the right end of the bar above the diagram, to read the code again after you changed it.
- Double-click a class or a protocol to open the file it is written in, and move a card to where it reads best.
- Ask the agent how the program is composed, or to move the cards, to add notes, to arrange them automatically or to refresh the diagram. It works on a diagram that was opened once.

It follows programs that make their classes by hand, the dependencies of FastAPI, and the containers of dependency-injector and injector. A dataclass or a pydantic model that only holds values, such as a period or a reading, is no part of the diagram.

## How it reads the code

The source is read and followed from where each program begins: the scripts of a `pyproject.toml`, a module that is run by itself (`if __name__ == "__main__"`), or an application of FastAPI. Your own Python makes the form of the source with its standard library alone: nothing of your program is imported or run, and none of its packages need to be installed for it. Reading needs Plicea on your own computer, with Python on it.

What was read is kept beside the item, as `.dependencies.adp` in a folder and as `main.dependencies.adp` beside `main.py`, so that it is part of your project and anyone who opens it sees the diagram, in the online version too.
