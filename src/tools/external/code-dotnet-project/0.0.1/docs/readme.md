# .NET project

A designer for .NET projects: the SDK-style project files (`.csproj`) that Visual Studio, Rider and the dotnet CLI build, opened in a designer of their properties. A project is the folder of its project file, as a Solution Explorer shows it: the folder `Atlas.Grid` with `Atlas.Grid.csproj` in it is the project Atlas.Grid in the hierarchy, and its C# files, its other files and its subfolders are shown under it.

![The feeder viewer, a WPF application, on the Application page of the designer, with the files of its folder under it in the Explorer](code-dotnet-project.png)

## What you can do

- Find every file of a project under it in the Explorer: its C# files, its XAML files, its project file and whatever else its folder holds. Renaming the project's folder renames its project file with it.
- Set what a project is built as (a class library, a console application or a Windows application), the frameworks it targets, its assembly name and root namespace, and whether it uses Windows Forms or WPF, on the Application page.
- Turn on nullable reference types and implicit usings, choose the language version, define conditional symbols and decide how warnings are taken, on the Build page.
- Describe the NuGet package it packs into on the Package page.
- Add, change and remove NuGet packages and references to other projects of the hierarchy on the References page. Where a `Directory.Packages.props` above the project says the versions, leave the version of a package empty here: the .NET package management tool changes them for every project at once.
- Build it, run it, run its tests and stop its program from the bar at the top or from the run configurations in the title bar, and read what it wrote in the Console window. Building and running need Plicea on your own computer with the .NET SDK installed.
- Debug its program: set breakpoints beside the line numbers of its C# files, choose Debug, and step through the program in the Debug window, with its call stack and variables. Debugging uses [netcoredbg](https://github.com/Samsung/netcoredbg/releases), the open debugger of .NET. Where your computer has none, Settings > Tools > .NET project > Debugger says so and offers Download and install, which gets the latest netcoredbg for Plicea alone and fills in where it is. You can also put netcoredbg on the PATH, or name its program or the folder it is in there. Where a program cannot be debugged, the Problems window opens and says why.
- See what the project file says wrong, and what a build finds wrong, in the Problems panel; a build error opens its file.
- Edit the file as text whenever you like: the designer writes every change into the XML itself, so the file stays exactly what Visual Studio and Rider read.
- Let the agent read the project and change its properties, packages and references, build it, list and run its tests, run its program, and debug its program with breakpoints as you do, and work on a project together with others through Collaborate.

![The run configurations of the title bar, with the project run and debugged from its line](code-dotnet-run-configurations.png)

## Where it got its ideas

The pages follow Visual Studio's project property pages and Rider's project properties; the run and debug actions follow Rider's run configurations and the C# Dev Kit of Visual Studio Code.
