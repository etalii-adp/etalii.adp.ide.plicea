# Node.JS Project

A designer for Node.js projects: the `package.json` of one package, a library, a service, a web interface or its tests, and the folder it is in. The project is shown in the hierarchy wherever it sits, with the files and folders of its folder under it, and opens in a designer of its package, scripts and dependencies.

![The outage service, a package of the Atlas outages solution, on the Package page of the designer](code-nodejs-project.png)

## What you can do

- Set the package's name, version, description, module type and whether it is private on the Package page.
- Add, change and remove its scripts on the Scripts page, and run one from its line.
- Add, change and remove its dependencies and development dependencies, other packages of the workspace among them, on the Dependencies page.
- Install, build, run its scripts and stop an installation, a build or a script that is under way from the bar at the top or from the run configurations in the title bar, and read what it wrote in the Console window. This needs Plicea on your own computer with Node.js installed.
- Debug a script: set breakpoints beside the line numbers of its TypeScript and JavaScript files, choose Debug on the script's line in the run configurations, and step through the program in the Debug window, with its call stack and variables. A script that starts other Node.js programs, as one that runs npm, is debugged in each of them. This needs Node.js 22.18 or later, which runs TypeScript as it is.
- See what the package.json says wrong in the Problems panel.
- Edit the file as text whenever you like: the designer writes each change as npm itself writes the file, keeping its indentation and line endings.
- Let the agent read the package and change its fields, scripts and dependencies, install and build it, list and run its tests and its scripts, and debug a script with breakpoints as you do, and work on it together with others through Collaborate.

## Where it got its ideas

The pages follow npm's package.json and the package views of Visual Studio Code and WebStorm.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
