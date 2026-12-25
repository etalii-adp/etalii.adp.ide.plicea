# USD Scene (binary)

A 3D view of a USD scene in one of its binary forms: a package (`.usdz`) or a crate file (`.usdc`, or a `.usd` that is one). Such a file is looked at here; a scene that is to be changed is kept as a text layer (`.usda`), which the USD Scene tool opens.

![A switchgear cabinet from a USD package: the outline of its prims at the left, and the 3D viewport](scene-usd-binary.png)

## What you can do

- See the scene in 3D, turn and move the view, and look at any prim of it.
- Walk through its prims, its materials, what moves over time and, of a package, the files it holds, in the tabs of the outline.
- Read what a prim holds in the Properties: its type and every property with its value.
- Play what moves over time, and drag through it.
- Ask the agent to read the scene, and look at it with others at the same time.

Whatever is wrong in the file is listed in the Problems: a file that is no USD file, a crate file that cannot be read, and a package whose files are compressed or not placed as a USD package asks.

## What it does not do

- Nothing of the file is changed: no prim is moved, added or removed.
- A file another file refers to is not looked for; a package shows what it holds.
- While it is shared, guests see a file up to about 650 KB; a larger one stays with its host.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
