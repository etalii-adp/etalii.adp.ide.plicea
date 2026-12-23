# What library-image is made of

The tool reads, shows, edits and writes pictures with packages of npm, which Plicea's `package.json` and its lock file name at exact versions. A page loads none of them until an image is opened.

| Part | Version | Licence | What it gives |
| --- | --- | --- | --- |
| [fabric](https://www.npmjs.com/package/fabric) (Fabric.js) | 7.4.0 | MIT (`LICENSE-Fabric`) | The canvas: drawing a picture with its filters and the objects on it, and selecting, moving, scaling, turning and typing in them |
| [gifenc](https://www.npmjs.com/package/gifenc) | 1.0.3 | MIT (`LICENSE-gifenc`) | Writing a GIF file, which no browser does |
| [fast-png](https://www.npmjs.com/package/fast-png) | 8.0.0 | MIT (`LICENSE-fast-png`) | Reading and writing the pixels of a PNG file where there is no browser, for the agent |
| [iobuffer](https://www.npmjs.com/package/iobuffer) | 6.0.2 | MIT (`LICENSE-iobuffer`) | What fast-png reads and writes bytes with |
| [fflate](https://www.npmjs.com/package/fflate) | 0.8.4 | MIT (`LICENSE-fflate`) | What fast-png compresses with |
| [jpeg-js](https://www.npmjs.com/package/jpeg-js) | 0.4.4 | BSD-3-Clause (`LICENSE-jpeg-js`) | Reading and writing the pixels of a JPEG file for the agent |
| [omggif](https://www.npmjs.com/package/omggif) | 1.0.10 | MIT (`LICENSE-omggif`) | Reading the pixels of a GIF file for the agent |
| [Arimo](https://www.npmjs.com/package/@expo-google-fonts/arimo) | 0.4.3 | OFL-1.1 (`LICENSE-Arimo`) | The outlines of the letters the agent writes on a picture (`letters.json`) |

Reading what a file is, reading and writing a BMP file, and drawing for the agent are Plicea's own (`format.ts`, `bmp.ts`, `raster.ts`). Browsers write PNG and JPEG files themselves.

`letters.json` holds the outlines of 344 letters and signs of Arimo Regular: those of Latin, Latin-1 and Latin Extended-A, and common punctuation, arrows and signs. They were read from `400Regular/Arimo_400Regular.ttf` of the package with opentype.js, in the units of the font, with how wide each letter is.

The licence texts are as the packages carry them; omggif states its licence in its readme.

| File | SHA-256 |
| --- | --- |
| `LICENSE-Arimo` | `11cce536cd2f3864d767003af5dcd739e2e15818cf2279b6175edeadd3960992` |
| `LICENSE-Fabric` | `eda412692b7398293a049ecf913319da26eb8f7fe27f10709821dd187b517e0b` |
| `LICENSE-fast-png` | `47ec9747cf2c470a505fcb20f3ec2ff2e60ea4febaf2e1e7041a24fc369fac3c` |
| `LICENSE-fflate` | `0a1df3a083d0c010560aa342e87959c8c1070e6fd54545741f083f22d0c8b551` |
| `LICENSE-gifenc` | `47bc590c39d8ccccfc544875a9faebf44bafa828ef20315b396b5d0629f0cfd6` |
| `LICENSE-iobuffer` | `1c22118fd112e8c394a5ec0598d2e2dfcdc19b3e1055ac3eaccdb2522b777335` |
| `LICENSE-jpeg-js` | `c0a8512eabe960492fefd4f287523eb3b5ca1518ca37ef0ec83344cd7f089cb8` |
| `LICENSE-omggif` | `2aa833c36013b74839ca6c1034a89ca68990eae145ae9d837107351f290239db` |

What it does not do: it writes no animated GIF, and it opens no picture of another format, such as WebP, TIFF or SVG.
