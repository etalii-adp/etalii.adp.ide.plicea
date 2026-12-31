# .NET xUnit tests

A Tests view for .NET code: it lists the xUnit tests of a .NET solution, a .NET project or a whole folder of the hierarchy, runs them and shows what each came to.

It is a tool you add to the items whose tests you want to see: choose Add Tool > .NET xUnit tests in the context menu of a solution, a project or a folder, and the item shows Tests beside its other views. Remove Tool takes it away again. Each item keeps the tools added to it in its `.adp`, under `tools`.

![The tests of the Atlas.Grid solution in its Tests view, one of them chosen](code-dotnet-tests-xunit.png)

## What you can do

- Open a solution, a project of tests or a folder that holds them, with the tool added to it, as Tests: every `[Fact]` and `[Theory]` below it is listed as a tree of projects, classes and tests, as soon as it is written and before anything is built.
- Run all the tests, only those that failed last time, or the project, class or test you chose; each run builds what it needs first.
- See at a glance what passed, failed, was skipped or has not run yet, with how long each took and the counts over the whole tree.
- Choose a test to read its message, stack trace and output, and the result of each case of a theory; double-click it to open the C# file it is written in.
- Run the tests of an item it was added to from its context menu with Run Tests, or from the run widget of the title bar, where each such item offers Tests in it.
- See what the .NET solution and .NET project tools are building or running while the tests run: the Tests view and those tools share their runs.

Running tests needs Plicea on your own computer with the .NET SDK installed; the online version lists the tests from the C# files of the project.

## Where it got its ideas

The tree, the marks and the details follow Rider's unit test explorer, Visual Studio's Test Explorer and the Testing view of the C# Dev Kit for Visual Studio Code, which all aggregate the tests of a solution, a folder of it or one project.
