# What library-scene is made of

The tool draws 3D scenes with a package of npm, which Plicea's `package.json` and its lock file name at an exact version. A page loads it only when a scene or a model is opened.

| Part | Version | Licence | What it gives |
| --- | --- | --- | --- |
| [three](https://www.npmjs.com/package/three) (three.js) | 0.188.0 | MIT (`LICENSE-three`) | The viewport: drawing meshes, materials, lights and cameras with WebGL, loading a glTF or GLB file (`GLTFLoader`), playing its animations, and the handles that move, turn and scale what is selected (`TransformControls`) |

Reading, changing and checking a USD text layer (`usd/`), reading, changing and checking a glTF asset and the container of a GLB file (`gltf/`), the orbiting camera of the viewport and the building of a USD stage from its prims (`client/`) are Plicea's own. The USD text form is read as OpenUSD documents it; no code of OpenUSD is used. The checks of a glTF asset follow the glTF 2.0 specification of the Khronos Group; they are not the Khronos validator.

The licence text is as the package carries it.
