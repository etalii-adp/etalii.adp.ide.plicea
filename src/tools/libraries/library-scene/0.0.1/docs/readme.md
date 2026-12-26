# 3D scene library

What Plicea's 3D tools share: the page with the outline and the 3D viewport, the reading, changing and checking of USD scenes and glTF models, and what the agent and Collaborate do with them.

![The page every scene tool has: the outline of the scene at the left, and the viewport that draws it](scene-usd.png)

## What you can do

- Show a USD scene with everything it refers to, glTF and GLB models, other USD layers and pictures, in one viewport, and a glTF or GLB model on its own.
- Turn the view with the left button, move it with the button every canvas of Plicea moves with, and zoom with the wheel; look at what is selected, or through a camera of the scene.
- Move, turn and scale what is selected with handles in the viewport, or by its numbers in the Properties.
- Try out the physics of a scene on the time bar: its rigid bodies fall and collide, worked out by Rapier, and are put back as the file has them.
- Play what moves over time, and drag through it.
- Tell the story of a scene, kept in a file of its own beside it: shots through the cameras of the scene with captions, clicks that go to a shot or say a text, and smoke, sparks, a glow or a pulse drawn on it. Where the format keeps what moves as keys a person sets, as USD does, the time bar marks the keys of what is selected, goes from one to the next, and sets or removes a key at the moment that shows.
- Have a file checked whenever it changes, with what is wrong on its line in the Problems.

The USD Scene, the glTF Model and the GLB Model are each their file format on top of this library.

## What it does not do yet

- A binary USD file (`.usd`, `.usdc`, `.usdz`) is not read: save it as text (`.usda`) to open it here.
- The shapes of a mesh are shown and not changed.
- Models compressed with Draco or Meshopt, and pictures in KTX2, are not shown.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
