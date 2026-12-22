# What library-image is made of

The tool shows and edits pictures with two packages of npm, which Plicea's `package.json` names at exact versions and which no page loads until an image is opened.

| Part | Version | Licence | What it gives |
| --- | --- | --- | --- |
| [fabric](https://www.npmjs.com/package/fabric) (Fabric.js) | 7.4.0 | MIT (`LICENSE-Fabric`) | The canvas: drawing a picture with its filters and the objects on it, and selecting, moving, scaling, turning and typing in them |
| [gifenc](https://www.npmjs.com/package/gifenc) | 1.0.3 | MIT (`LICENSE-gifenc`) | Writing a GIF file, which no browser does |

Reading what a file is and writing a BMP file are Plicea's own (`format.ts`). Browsers write PNG and JPEG files themselves.

The licence texts are as the packages carry them.

| File | SHA-256 |
| --- | --- |
| `LICENSE-Fabric` | `eda412692b7398293a049ecf913319da26eb8f7fe27f10709821dd187b517e0b` |
| `LICENSE-gifenc` | `47bc590c39d8ccccfc544875a9faebf44bafa828ef20315b396b5d0629f0cfd6` |

What it does not do: it writes no animated GIF, and it opens no picture of another format, such as WebP, TIFF or SVG.
