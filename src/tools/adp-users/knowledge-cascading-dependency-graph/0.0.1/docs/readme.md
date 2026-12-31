# Cascading dependency graph

A diagram of what depends on what, that shows what fails when something it depends on fails.

![The services of the platform with the Telemetry stream failed and what it takes down](cascading-dependency-graph.png)

## What you can do

- Draw elements and the dependencies between them, and turn a dependency round.
- Fail an element and see what follows: red where too few inputs keep working, yellow where a service is impaired, green where it holds.
- Change how dependencies are drawn.
- Put notes in Markdown beside the graph, from the Toolbox or its menu, in a color of your own.
- Let the agent build the graph, and work on it together with others through Collaborate.

## How it is kept

A folder with a `.adp` file.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
