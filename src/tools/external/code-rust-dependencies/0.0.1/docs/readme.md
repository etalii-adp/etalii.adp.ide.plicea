# Rust dependencies

A Dependencies view for Rust: a diagram of how a program is put together with dependency injection, with which struct answers for which trait, what each of them takes, how long it lives, and which of them are never used together.

It is a tool you add where you want to see it: choose Add Tool > Rust dependencies in the context menu of a folder, a Rust solution, a Rust project or a Rust file, and the item shows Dependencies beside its other views. Remove Tool takes it away again.

![The dependencies of the Smart Meter Hub, with one of its tariffs chosen](code-rust-dependencies.png)

## What you can do

- See the hierarchy from the start of the program down: each arrow says whether something is taken by a parameter of `new` or set as a field.
- Look at it by Traits, by Structs, or by Both, where each trait stands around the structs that answer for it.
- Choose what the program itself chooses: where its `main` depends on a condition, such as an `if` over an option of the command line or a `match` over an environment variable, that condition is one of the options in the header beside the levels, and what is not in use with your choice is dimmed. A condition is offered only where the code itself names every value it compares with.
- Read how long each struct lives: Singleton, Scoped, Transient, or Unknown where the code does not say it.
- Find what does not fit in the Problems window, such as structs that need each other in a circle, each with the choices it goes wrong in.
- Put notes in Markdown beside the cards, in a color of your own, from the Toolbox or the menu of the diagram. They stay when the source is read again.
- Press Refresh, at the right end of the bar above the diagram, to read the code again after you changed it.
- Double-click a struct or a trait to open the file it is written in, and move a card to where it reads best.
- Ask the agent how the program is composed, or to move the cards, to add notes, to arrange them automatically or to refresh the diagram. It works on a diagram that was opened once.

It follows programs that make their structs by hand, which is how Rust programs are put together: with `new`, `default` or a struct written out, and passed on as they are, by reference, or in a `Box`, an `Rc` or an `Arc`, as a trait object or for a generic parameter. A struct that only holds values, such as a reading or a price, is no part of the diagram. What a macro writes is not followed, and neither is what a crate you did not write makes.

## How it reads the code

The source is read and followed from the `main` of each binary, through the crates of the workspace that it uses. Nothing is built or run, and Rust does not need to be installed for it. Reading needs Plicea on your own computer.

What was read is kept beside the item, as `.dependencies.adp` in a folder and as `main.dependencies.adp` beside `main.rs`, so that it is part of your project and anyone who opens it sees the diagram, in the online version too.
