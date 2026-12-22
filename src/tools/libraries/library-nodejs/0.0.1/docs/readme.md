# Node.js

What Plicea's Node.js tools share: `package.json` files read and changed as npm leaves them, the tests a TypeScript or JavaScript file holds for the test runner of Node.js, and installing, building, testing and running with Node.js and npm, pnpm or yarn.

![A Node.js solution in its designer, read and changed through this library](code-nodejs-solution.png)

## What you can do

- Read a package's name, version, type, workspaces, scripts and dependencies, each with the line it is written on, and what is wrong in them.
- Change one of them as npm itself writes the file, with its indentation and line endings kept.
- Find the tests of a TypeScript or JavaScript file before anything is run.
- Install, build, test and run with the Node.js of your computer, with the errors of a build by tsc and the results of the tests read back.
- Debug a script under the inspector of Node.js, every Node.js process it starts included, for the Debug window and for the agent.

## Settings

Settings > Tools > Node.js holds what every Node.js tool installs, builds, tests and runs with.

| Setting | What it says |
| --- | --- |
| node program | Where node is, by its path or that of its folder. Left empty, it is looked for on the PATH. The version that is found is shown below the field, and what a script starts finds the same one |
| Package manager | npm, pnpm or yarn, or the one the project uses: what its `package.json` names (`packageManager`), else what its lock file is of, else npm |
| Environment variables | Added to the environment of every install, build, test, run and debugging |

The program and the variables are set by you or the host instance alone, never by a project or a workspace, and the variables are kept as plain text. TypeScript has no setting: a project is built with the compiler it depends on itself. Tests and scripts are started by Node.js itself, so a project of yarn needs its `node_modules` folder (`nodeLinker: node-modules`), not Plug'n'Play.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
