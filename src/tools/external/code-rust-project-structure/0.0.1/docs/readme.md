# Rust Project Structure

A diagram of how the code of a Rust crate fits together: its modules, structs, enums, traits and functions on a canvas, beside the shapes of UML and flowcharts, the design patterns and your own notes.

![The modules, structs and traits of a crate on a canvas, linked to each other and to the design patterns they follow](code-rust-project-structure.png)

## What you can do

- Add the tool to a Rust project with Add Tool in its context menu, and open its canvas with the button Canvas. A project that has none yet offers to create one.
- Drag the structs, enums, traits and types of the crate from the Toolbox onto the canvas, or double-click them, and in the same way its modules, each a file with what it makes public, and its public functions. The Toolbox lists all that the folder of the canvas and the folders below it declare, and follows the source as it changes. What an `impl` block in the same file adds is shown with its type.
- See what each type is and what it holds: a type is drawn as a UML box with its members, read from its file. Double-click it to open that file.
- Add the shapes of UML and flowcharts, such as a component, a package, a decision or a database, and the design patterns, such as Strategy, Observer or Repository, each with a drawing of how it works.
- Find any of them with the search field at the top of the Toolbox, a type also by its module or its folder.
- Link elements by dragging from an anchor of one to another. A design pattern has an anchor for each of its roles, so an arrow says which part a type plays in it.
- Show a type as another shape or as a design pattern, with Shown as in the Properties panel.
- Add notes in Markdown, or put a Markdown document of the project on the canvas and edit it there.
- Learn from the Problems panel when a type on the canvas is not in its file any more, and take over what the source says now.
- Let the agent read the canvas, add types, shapes, patterns, notes and relations and change them, and work on a canvas together with others through Collaborate.

## How it is kept

A `.structure.adp` file in YAML, in the folder of the project or any folder below it. It holds where everything is on the canvas and how it is linked; the source files are only read, never changed.

## Where it got its ideas

The boxes of the types follow the class diagrams of UML, with a box for what only Rust has, such as a trait, and the patterns are those of the book Design Patterns, with a few every project knows, such as Repository and Dependency injection.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
