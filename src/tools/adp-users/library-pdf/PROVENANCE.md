# What library-pdf is made of

The tool writes PDF files with two packages of npm, which Plicea's `package.json` names at exact versions and which no page loads until a person asks a tool that needs this one for a PDF.

| Package | Version | Licence | What it gives |
| --- | --- | --- | --- |
| [jspdf](https://www.npmjs.com/package/jspdf) | 4.2.1 | MIT (`LICENSE-jsPDF`) | The PDF itself: its pages, their sizes, and the lines, curves and texts drawn on them |
| [svg2pdf.js](https://www.npmjs.com/package/svg2pdf.js) | 2.9.0 | MIT (`LICENSE-svg2pdf`) | The drawing of an SVG drawing onto a page of jsPDF as vectors, so a printed page is as sharp as the drawing |

The licence texts are as the packages carry them.

| File | SHA-256 |
| --- | --- |
| `LICENSE-jsPDF` | `dc388ec35ff463288cdde3588a36fd4ed12a45deff053243b37309acc9ef583b` |
| `LICENSE-svg2pdf` | `04db7fb792d065c8c9a0e3a7a8255cd36e32b263ca023cbea10daee4a45132b8` |

What it does not do: it draws no font of its own into a PDF. A text of a drawing is written in the PDF's own serif font, so a tool that draws in a font of its own, as music is drawn in Bravura, turns those texts into outlines before it hands the drawing over.
