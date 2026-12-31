# .NET package management

A designer for the NuGet packages of a folder of .NET projects. It opens `Directory.Packages.props`, the file in which NuGet's central package management says the version of every package once, and shows the packages as Rider's NuGet window does: what can be updated, what is installed, what was brought along, and which projects use it.

![The packages of the example's .NET code: three to update, the four that are installed, and the details of the xUnit runner with its versions, its dependencies and the projects below the file](code-dotnet-packages.png)

## What you can do

- See at once which packages have a newer version, tick those you want and press Update, or update every package with the arrow in the bar at the left. Tick Prerelease to count prereleases as well.
- Find packages on nuget.org under Discover, read what a package is, its license, its frameworks and its dependencies, and add it to a project with the plus beside that project. Its version goes into `Directory.Packages.props`, and the project references the package without a version.
- Choose any version of a package to upgrade or downgrade it for every project at once. Packages that share one property for their version, such as `$(XunitVersion)`, change together.
- Take a package out of one project, or out of the file and every project that uses it.
- List the packages of the whole solution or of one project, search them, and sort them by name or with what needs attention first.
- Restore the packages, and see which others they brought along under Implicitly Installed Packages. The Console window shows what the restore writes. Restoring needs Plicea on your own computer with the .NET SDK installed.
- See a package with a known vulnerability, a version that is missing or said twice, and what a restore finds wrong, in the Problems panel.
- Start with projects that say their versions themselves: Move Versions Here says each of them in the file, the highest where projects differ, and takes them out of the projects.
- Undo any of these as one step, also where it changed the file and several projects.
- Edit the file as text whenever you like: the designer writes every change into the XML itself, so the file stays exactly what Visual Studio, Rider and the dotnet CLI read.
- Let the agent read the packages, search nuget.org, list what can be updated, change versions and restore, and work on them together with others through Collaborate.

## How to start

Add .NET package management to the folder that holds your projects or your solution, or right-click a `Directory.Packages.props` that is there already in the File System view and choose Add as .NET package management. Then open Discover, choose a package and press the plus beside a project.

Newer versions, the search and the details come from [nuget.org](https://www.nuget.org/), which is asked for the packages by their names from your own computer. The online version of Plicea asks no other site: it shows and changes the packages, without what is newer. Where nuget.org cannot be reached, the Problems panel says why. Plicea keeps trying while the packages are open, and the error goes away once nuget.org answers.

## Where it got its ideas

The lists, the details and the bar follow the [NuGet window of JetBrains Rider](https://www.jetbrains.com/help/rider/Reference_Windows_NuGet.html); the file is that of [NuGet's central package management](https://learn.microsoft.com/nuget/consume-packages/central-package-management).
