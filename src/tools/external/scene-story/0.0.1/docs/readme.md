# Scene Story

The story of a 3D scene: what a person is shown of a USD scene and in which order, what they can click, and what is drawn on the scene beside what it holds. A story is a file of its own beside the scene (`.adp`, in YAML), which names the scene and never changes it, so one scene can have several stories: a tour for visitors, a morning round, an incident played back.

![The story of a substation: its shots at the left, a transformer seen through the camera of its shot with smoke over its cooling and a caption under the picture, and the storyline on the time bar](scene-story.png)

## What you can do

- Build a storyline of shots. Each shot is shown for some seconds through a camera of the scene, while the scene stands still or moves between two time codes, with a caption under the picture.
- Play the storyline on the time bar, or drag through it: the view goes from camera to camera as the shots change.
- Say what a click does. A click on a prim of the scene, or on anything under it, goes to a shot or says a text; click in the viewport to try it.
- Draw effects on the scene: smoke that rises from a prim, sparks that fly from it, a glow around it or a pulse on the ground under it, in every shot or in the shots you choose.
- Add shots, interactions and effects from the Toolbox, set them in the Properties, and move a shot earlier or later from its menu.
- Look at the scene alone as well: where the scene moves, the time bar also plays its stage time.
- Work with the agent, which reads a story and changes it with the same steps, and with other people in a collaboration, where each shot, interaction and effect is shared by itself.

## What it checks

A story that names no scene, a scene that is not there, a shot through a prim that is no camera, an interaction or an effect at a prim the scene does not have, a click that goes to a shot that was taken away, and time codes outside what the scene moves over are listed in the Problems. The scene is read again when it changes, so renaming a prim in the scene shows in the stories that name it.

## What it does not do

- It does not change the scene. Cameras, prims and what moves are made in the USD Scene tool.
- A story is about a USD text layer (`.usda`); a glTF model or a binary USD file has no story yet.
- The effects are drawn by Plicea and are not written into the scene, since USD and glTF have no agreed form for them; another program that opens the scene does not show them.
- A click does one thing: it goes to a shot or says a text.
