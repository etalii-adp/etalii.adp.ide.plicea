# .NET C# project structure

A diagram of how the C# code of a .NET project fits together: its classes, interfaces, enums, records and other types on a canvas, beside the shapes of UML and flowcharts, the design patterns and your own notes.

![The types of a class library on a canvas, linked to each other and to the design patterns they follow](code-dotnet-project-structure.png)

## What you can do

- Add the tool to a .NET project with Add Tool in its context menu, and open its canvas with the button Canvas. A project that has none yet offers to create one.
- Drag the C# types from the Toolbox onto the canvas, or double-click them. The Toolbox lists every type declared in the folder of the canvas and the folders below it, and follows the source as it changes.
- See what each type is and what it holds: a type is drawn as a UML box with its members, read from its C# file. Double-click it to open that file.
- Add the shapes of UML and flowcharts, such as a component, a package, a decision or a database, and the design patterns, such as Strategy, Observer or Repository, each with a drawing of how it works.
- Find any of them with the search field at the top of the Toolbox, a type also by its namespace or its folder.
- Link elements by dragging from an anchor of one to another. A design pattern has an anchor for each of its roles, so an arrow says which part a type plays in it.
- Show a type as another shape or as a design pattern, with Shown as in the Properties panel.
- Add notes in Markdown, or put a Markdown document of the project on the canvas and edit it there.
- Learn from the Problems panel when a type on the canvas is not in its file any more, and take over what the source says now.
- Let the agent read the canvas, add types, shapes, patterns, notes and relations and change them, and work on a canvas together with others through Collaborate.

## How it is kept

A `.structure.adp` file in YAML, in the folder of the project or any folder below it. It holds where everything is on the canvas and how it is linked; the C# files are only read, never changed. An older `.netstructure` file still opens.

## Where it got its ideas

The boxes of the types follow the class diagrams of UML, the shapes those of flowcharts, and the patterns are those of the book Design Patterns, with a few every .NET project knows, such as Repository and Dependency injection.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
