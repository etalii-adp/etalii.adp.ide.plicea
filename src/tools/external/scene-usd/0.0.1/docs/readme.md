# USD Scene

A 3D view of a Universal Scene Description file (`.usda`), the root of a scene made of many files: the glTF and GLB models, the other USD layers and the pictures it refers to are all drawn in one viewport, and the scene is changed there.

![A USD scene of a substation: the outline of its prims at the left, the 3D viewport with a drone selected, and the timeline with the keys of its flight](scene-usd.png)

## What you can do

- See the whole scene in 3D, with every model file it refers to in its place.
- Walk through its prims in the outline, and through its materials, what moves over time, what takes part in physics and the files it names, each in a tab of its own.
- Add groups, shapes, cameras, lights and materials from the Toolbox, and place a model file of your project in the scene.
- Move, turn and scale what is selected with handles in the viewport (Move, Turn and Scale in the Toolbox), or type its numbers in the Properties.
- Set colours, bind materials, make something a rigid body or a collider and set its mass in the Properties.
- Try out the physics: choose "Physics, tried out" on the time bar and play, and the rigid bodies fall with the gravity of the physics scene and come to rest on what collides. Nothing of it is written to the file.
- Have a material read its colour from a picture file of your project: name the file in the Properties of the material.
- Look through the cameras of the scene, and play what moves over time.
- Make something move: set a key of where it is at a moment with the key button of the time bar (K), go to another moment and place it there. The time bar marks the keys of what is selected, and its arrows go from one key to the next.
- Open the file as text at any time: a change made in the viewport changes only the lines it is about, so comments and layout stay as you wrote them.
- Ask the agent to read the scene and change it, and work on it with others at the same time.

Whatever is wrong in the file, a mistake in its text, a path that leads to no prim, a model file that is not there, is listed in the Problems on its line.

## What it does not do yet

- A binary USD file (`.usd`, `.usdc`, `.usdz`) is not changed here: the USD Scene (binary) tool shows it, and saved as text (`.usda`) it opens here.
- A prim written inside a variant is shown, and changed in the text of the file.
- Keys are of where a prim is, how it is turned and how large it is; what else changes over time, as a colour, is played, and changed in the text of the file.
- Subdivision surfaces, curves and points are not drawn.
- Where physics is tried out a body collides as the boxes around its shapes, a sphere as a ball; joints are not tried out.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
