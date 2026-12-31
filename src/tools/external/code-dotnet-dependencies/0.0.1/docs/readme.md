# .NET C# dependencies

A Dependencies view for C#: a diagram of how a program is put together with dependency injection, with which class answers for which interface, what each of them takes, how long it lives, and which of them are never used together.

It is a tool you add where you want to see it: choose Add Tool > .NET C# dependencies in the context menu of a folder, a .NET solution, a .NET project or a C# file, and the item shows Dependencies beside its other views. Remove Tool takes it away again.

![The dependencies of the Atlas.ConsoleClient program, with one of its switches chosen](code-dotnet-dependencies.png)

## What you can do

- See the hierarchy from the start of the program down: each arrow says whether something is taken by a constructor, a property or a field.
- Look at it by Interfaces, by Classes, or by Both, where each interface stands around the classes that answer for it.
- Choose what the program itself chooses: where its composition depends on a condition, such as a `switch` over a setting or the environment it runs in, that condition is one of the options in the header beside the levels, and what is not in use with your choice is dimmed. A condition is offered only where the code itself names every value it compares with. A condition of several parts, such as `live && debug` with its `else`, gives an option for each part, and each combination shows what the program makes then.
- Read how long each class lives: Singleton, Scoped, Transient, or Unknown where the code does not say it.
- Find what does not fit in the Problems window: something that is taken and registered nowhere, a singleton that holds on to something scoped, and classes that need each other in a circle, each with the choices it goes wrong in.
- Put notes in Markdown beside the cards, in a color of your own, from the Toolbox or the menu of the diagram. They stay when the source is read again.
- Press Refresh, at the right end of the bar above the diagram, to read the code again after you changed it.
- Double-click a class or an interface to open the file it is written in, and move a card to where it reads best.
- Ask the agent how the program is composed, or to move the cards, to add notes, to arrange them automatically or to refresh the diagram. It works on a diagram that was opened once.

It follows the container of Microsoft (`IServiceCollection`), Autofac, and programs that make their classes by hand in `Program.cs` or `Main`.

## How it reads the code

The code is read by Roslyn, the C# compiler of the .NET SDK on your computer, and nothing of your program is run. Reading needs Plicea on your own computer with the .NET SDK installed. Restore the packages of a project first, so that types of its packages are known.

What was read is kept beside the item, as `.dependencies.adp` in a folder and as `Program.dependencies.adp` beside `Program.cs`, so that it is part of your project and anyone who opens it sees the diagram, in the online version too.
