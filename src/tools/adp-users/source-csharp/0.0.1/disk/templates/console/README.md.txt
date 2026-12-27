# Task tool

A command-line tool that keeps a list of tasks in a file.

```
dotnet run --project TaskTool.Cli -- add "Call the plumber" --due 2030-05-01
dotnet run --project TaskTool.Cli -- list
dotnet run --project TaskTool.Cli -- done 1
```

It needs the [.NET 10 SDK](https://dotnet.microsoft.com/download). The tasks are in `tasks.json` in the folder it runs in; `--file` names another. Test it with `dotnet test`.

`TaskTool.Core` holds the list and its rules, `TaskTool.Cli` the commands, and `TaskTool.Tests` the tests of both. A new command is a line in `Commands.cs`.
