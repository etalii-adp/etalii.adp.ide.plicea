# .NET

What Plicea's .NET tools share: solution files (`.slnx`), project files (`.csproj`) and the central package versions (`Directory.Packages.props`) read and changed as Visual Studio and Rider leave them, the xUnit tests of C# code, and building, testing and running with the dotnet CLI.

![A .NET solution in its designer, read and changed through this library, with the bar that builds, runs and tests it](code-dotnet-solution.png)

## What you can do

- Read a solution's projects, folders, build types and platforms, and a project's properties, packages and references, each with the line it is written on.
- Change one of them while the rest of the file stays as it was, with its indentation, line endings and comments.
- Find the xUnit tests of a C# file before anything is built.
- Read the version of every package from `Directory.Packages.props`, change it where it is written, and hold a project to it.
- Restore, build, test and run with the .NET SDK of your computer, with the errors of a build and the results of the tests read back.
- Debug a project's program under netcoredbg, for the Debug window and for the agent.

## Settings

Settings > Tools > .NET holds what every .NET tool builds, tests and runs with.

| Setting | What it says |
| --- | --- |
| dotnet program | Where dotnet is, by its path or that of its folder. Left empty, it is looked for on the PATH. The version of the SDK that is found is shown below the field; a `global.json` in the project chooses among the SDKs that are installed |
| Default build type | Debug or Release, until another is chosen in a designer. Debugging always builds in Debug |
| Environment variables | Added to the environment of every restore, build, test, run and debugging |

The program and the variables are set by you or the host instance alone, never by a project or a workspace, and the variables are kept as plain text. Where netcoredbg is, for debugging, is a setting of the .NET project tool.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
