# .NET Solution

A designer for .NET solutions: the XML solution files (`.slnx`) that Visual Studio, Rider and the dotnet CLI open, shown in the hierarchy wherever they sit and opened in a designer of their projects, solution folders and configurations.

## What you can do

- See the projects a solution holds, open each one in the .NET Project designer, give it the name it shows by and put it in a solution folder, on the Projects page.
- Add a project of the hierarchy to the solution from a list, or take one out; its files stay where they are.
- Add, rename and remove solution folders, such as `/src/` and `/tests/`, on the Folders page.
- Choose the build types (Debug, Release) and platforms (Any CPU, x64) the solution is built in, on the Configurations page.
- Build the whole solution, run its tests, and run or start to debug the project you chose as its startup project, from the bar at the top or from the run configurations in the title bar; read what it wrote on the Output page. Building and running need Plicea on your own computer with the .NET SDK installed.
- See what the solution file says wrong, a project it names that is not there, and what a build finds wrong, in the Problems panel.
- Edit the file as text whenever you like: the designer writes every change into the XML itself, so the file stays exactly what Visual Studio and Rider read.
- Let the agent read the solution and change its projects, folders and configurations, and work on a solution together with others through Collaborate.

## Where it got its ideas

The pages follow Visual Studio's Solution Explorer and solution properties and Rider's solution configurations; the startup project and the run and debug actions follow Rider's run configurations.
