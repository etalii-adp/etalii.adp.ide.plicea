# Sankey diagram

A Sankey diagram follows a quantity that is kept as it moves, such as money through an income statement, energy from its sources to its uses or people through their outcomes, and shows how it divides and combines: every band is as thick as what it carries and every bar as tall as what passes through it, on one scale.

![A year of energy from its sources through the grids to who uses it, each band as thick as what it carries](sankey-diagram.png)

## What you can do

- Add nodes from the toolbox or the context menu, and draw a flow from one node to another with the Relation way.
- Give each flow its value, and step it up and down with + and -.
- Give each node its name, color, note and its own way of writing its value in Properties, and say how the whole diagram writes values, as `€{value}M` or `{value} TWh`.
- Let the flows place the nodes in columns, or put a node in a column yourself.
- Drag a node up or down its column, or let Arrange Diagram order every column so that the bands cross least.
- Draw the diagram thicker or thinner, and choose whether a flow takes the color of the node it leaves or the node it reaches.
- Link a node to the same thing in another document.
- Put notes in Markdown beside the diagram, from the Toolbox or its menu, in a color of your own.
- Import nodes and flows, and let the agent add, move and change them.
- Work on the diagram together with others through Collaborate.

## How it is kept

One `.adp` file in YAML, with the keys of the Sankey diagram of the other ADP hosts. An older `.skv` file still opens.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
