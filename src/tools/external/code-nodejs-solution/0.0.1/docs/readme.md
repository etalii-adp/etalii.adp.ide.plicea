# Node.JS Solution

A designer for Node.js solutions: the root `package.json` of an npm workspace, which holds the packages of a TypeScript or JavaScript solution, shown in the hierarchy and opened in a designer of its workspaces, scripts and dependencies.

![The Atlas outages solution on the Workspaces page of the designer](code-nodejs-solution.png)

## What you can do

- See the packages of the workspace, each with its name, version and the folder it is in, and open one from its line, on the Workspaces page.
- Add a package of the hierarchy to the workspace, or a folder pattern such as `packages/*`, and take one out again.
- Set the solution's name, version, description and module type on the Package page, its scripts on the Scripts page, and its dependencies and development dependencies on the Dependencies page.
- Install, build and run any script of the solution or of one of its packages from the bar at the top or from the run configurations in the title bar, stop what is under way, installations and builds included, and read what it wrote in the Console window. Installing, building and running need Plicea on your own computer with Node.js installed; a solution whose packages are not installed yet is installed before it is built.
- Debug any script of the solution or of one of its packages from its line in the run configurations, with breakpoints in TypeScript and JavaScript files, in the Debug window.
- See what the package.json says wrong, a workspace folder without a package.json, and what a build by tsc finds wrong, in the Problems panel; a build error opens its file.
- Edit the file as text whenever you like: the designer writes each change as npm itself writes the file, keeping its indentation and line endings.
- Let the agent read the solution and change its workspaces, scripts and dependencies, install and build it, list and run its tests and its scripts, and debug a script with breakpoints as you do, and work on a solution together with others through Collaborate.

## Where it got its ideas

The pages follow npm's workspaces and the package.json views of Visual Studio Code and WebStorm; the run configurations follow WebStorm's npm scripts.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
