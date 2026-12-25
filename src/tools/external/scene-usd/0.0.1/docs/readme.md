# USD Scene

A 3D view of a Universal Scene Description file (`.usda`), the root of a scene made of many files: the glTF and GLB models, the other USD layers and the pictures it refers to are all drawn in one viewport, and the scene is changed there.

![A USD scene of a pumping station: the outline of its prims at the left, and the 3D viewport with a pump selected](scene-usd.png)

## What you can do

- See the whole scene in 3D, with every model file it refers to in its place.
- Walk through its prims in the outline, and through its materials, what moves over time, what takes part in physics and the files it names, each in a tab of its own.
- Add groups, shapes, cameras, lights and materials from the Toolbox, and place a model file of your project in the scene.
- Move, turn and scale what is selected with handles in the viewport (Move, Turn and Scale in the Toolbox), or type its numbers in the Properties.
- Set colours, bind materials, make something a rigid body or a collider and set its mass in the Properties.
- Look through the cameras of the scene, and play what moves over time.
- Open the file as text at any time: a change made in the viewport changes only the lines it is about, so comments and layout stay as you wrote them.
- Ask the agent to read the scene and change it, and work on it with others at the same time.

Whatever is wrong in the file, a mistake in its text, a path that leads to no prim, a model file that is not there, is listed in the Problems on its line.

## What it does not do yet

- A binary USD file (`.usd`, `.usdc`, `.usdz`) is not read: save it as text (`.usda`) to open it here.
- A prim written inside a variant, or one that moves over time, is shown and played, and changed in the text of the file.
- Subdivision surfaces, curves and points are not drawn.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
