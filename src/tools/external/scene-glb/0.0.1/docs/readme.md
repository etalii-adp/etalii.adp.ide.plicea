# GLB Model

A 3D view of a GLB model (`.glb`), a glTF model in its one binary file: its nodes, meshes, materials and animations, looked at and changed in one page.

![A GLB model of a storage tank: the outline of its nodes at the left, and the 3D viewport](scene-glb.png)

## What you can do

- See the model in 3D, and walk through its nodes, meshes, materials, pictures and animations in the tabs of the outline.
- Move, turn and scale a node with handles in the viewport, or type its numbers in the Properties.
- Change a material: its colour, how much of a metal and how rough it is, its glow and whether it is see-through.
- Give a material pictures: for its colour, its roughness, its bumps, its shadows and its glow, each a PNG or JPEG file beside the model, named in the Properties.
- Add nodes and materials, give a node another material, copy and remove nodes.
- Play its animations, and drag through them.
- Ask the agent to read the model and change it, and work on it with others at the same time.

A change is written into the file itself; its shapes and pictures stay byte for byte as they were. Whatever is wrong in the file is listed in the Problems.

## What it does not do yet

- The shapes of a mesh are shown and not changed.
- Models compressed with Draco or Meshopt, and pictures in KTX2, are not shown.
- While it is shared, guests of a model larger than about 650 KB read and change its outline and Properties without seeing its shapes.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
