# GitHub Actions

A workflow of GitHub Actions on a canvas: what starts it, its jobs in the order they wait for each other, and the steps of each job. The canvas shows and changes GitHub's own `.yml` file where it is, so GitHub runs exactly what you see, and the comments and everything else in the file stay as they were written. Every file has a canvas of its own.

![The Release workflow of the Atlas Platform: a tag starts it, the outputs are made, released, and handed to winget and to production](github-actions.png)

## What you can do

- Start from a new workflow that GitHub runs as it is, or open one you have: put the `.github/workflows` folder of your repository in the project and add its files as GitHub Actions.
- Add events, jobs and steps from the Toolbox, from Add Event and Add Step at the foot of a card, or from the context menu: a job on one system or on several, a call of another workflow, commands, a checkout, Node.js, Python or .NET, a cache, and artifacts.
- Let a job wait for another by drawing a line from the dot at its right to the other job, and take the line away with Delete.
- Drag a step to another place or into another job, with the comments above it.
- Rename a job or a step in place with F2, and change the rest in Properties: the runner, the condition, the environment, the action and what it is given, the commands, environment variables, and the branches, paths or times an event listens to.
- See in Problems what GitHub would refuse, at its line, such as a job that waits for one there is not, a step with neither an action nor commands, or a call of a workflow that is missing.
- Switch to Text at any time to edit the file itself.
- Link a job to the same thing in another document.
- Put notes in Markdown beside the jobs, from the Toolbox or the menu of the diagram. They are kept in the workflow file as comments, which GitHub leaves alone.
- Let the agent read the workflow and add, change, move and remove its events, jobs and steps.
- Work on the workflow together with others through Collaborate.

## How it is kept

One `.yml` or `.yaml` file, in the syntax GitHub defines, normally in `.github/workflows`. A change rewrites only the lines it is about. Where a job is linked to another document, its shared id is kept in one comment line, `# links:`, which GitHub passes over. A value that is written once and used in several places with a YAML anchor is changed as text.

The canvas does not start a workflow and does not show its runs: GitHub does both, once the file is pushed.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
