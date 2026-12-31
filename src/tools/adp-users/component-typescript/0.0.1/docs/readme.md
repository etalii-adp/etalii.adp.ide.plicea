# TypeScript component

A TypeScript component of a solution, often one linked from a repository of its own, shown as a canvas of its source, tests and stories. Its types are checked as you work, and on your own computer it is built.

![The Live outage map component with a type error: the count over its canvas, and the error with its file in the Problems](component-typescript.png)

## What you can do

- See the source, tests and stories of a component as cards, with what each holds.
- Open each TypeScript file in its editor.
- See the type errors of the component in the Problems window as you change its files, in the online version as well, and open the file at the line by clicking one. Above the canvas stands how many there are and the version of TypeScript that found them.
- Install its packages and build it with the buttons above the canvas, read what that writes as it comes, and stop it. This needs Plicea on your own computer with Node.js installed. Where it cannot be done, the button says why.
- Let the agent arrange its canvas, read what the check found, install its packages, build it and read how that went.
- Work on its canvas and its files together with others through Collaborate: who joins sees the errors of the check too, and only you install and build.

## How the types are checked

- The component's own `tsconfig.json` says how strictly. A component without one is checked strictly, as a component of React for the browser.
- The check uses the TypeScript that comes with Plicea and changes no file. The build runs the `build` script of the component's own `package.json`, with the compiler installed there.
- Where packages are not installed, one warning names those whose types are missing, and what the code uses of them is not checked. The types of React come with Plicea.
- "Check types" of the TypeScript component in Settings › Tools switches the check off for a project.

## How it is kept

A folder with a `.adp` file, beside the component's own files: its `package.json`, its `tsconfig.json` and its code.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
