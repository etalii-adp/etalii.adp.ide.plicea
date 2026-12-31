# .NET solution

A designer for .NET solutions: the XML solution files (`.slnx`) that Visual Studio, Rider and the dotnet CLI open, opened in a designer of their projects, solution folders and configurations. A solution is the folder of its solution file, as `dotnet new sln` makes one: the folder `Atlas.Grid` with `Atlas.Grid.slnx` in it is the solution Atlas.Grid in the hierarchy, and its projects, its folders and its other files are shown under it.

![A solution of a class library, a Windows Forms application, a WPF application and its xUnit tests in the designer](code-dotnet-solution.png)

## What you can do

- Find everything the folder of a solution holds under it in the Explorer: its project folders, its `Directory.Packages.props`, its solution file and whatever else it holds. Renaming the solution's folder renames its solution file with it.
- See the projects a solution holds, open each one in the .NET project designer, give it the name it shows by and put it in a solution folder, on the Projects page.
- Add a project of the hierarchy to the solution from a list, or take one out; its files stay where they are.
- Add, rename and remove solution folders, such as `/src/` and `/tests/`, on the Folders page.
- Choose the build types (Debug, Release) and platforms (Any CPU, x64) the solution is built in, on the Configurations page.
- Build the whole solution, run its tests, and run or start to debug the project you chose as its startup project, from the bar at the top or from the run configurations in the title bar; read what it wrote in the Console window. Building and running need Plicea on your own computer with the .NET SDK installed.
- See what the solution file says wrong, a project it names that is not there, and what a build finds wrong, in the Problems panel.
- Edit the file as text whenever you like: the designer writes every change into the XML itself, so the file stays exactly what Visual Studio and Rider read.
- Let the agent read the solution and change its projects, folders and configurations, build it, list and run its tests, run one of its projects or debug it with breakpoints, and work on a solution together with others through Collaborate.

![The run configurations of the title bar, with Build and All Tests of the solution](code-dotnet-run-configurations.png)

## Where it got its ideas

The pages follow Visual Studio's Solution Explorer and solution properties and Rider's solution configurations; the startup project and the run and debug actions follow Rider's run configurations.
