# What library-vexflow is made of

The tool draws with three packages of npm, which Plicea's `package.json` names at exact versions and which no page loads until a tool that needs this one shows a document.

| Package | Version | Licence | What it gives |
| --- | --- | --- | --- |
| [vexflow](https://www.npmjs.com/package/vexflow) | 5.11.0 | MIT (`LICENSE-VexFlow`) | The drawing of staves, notes and every sign beside them, and the font Bravura as its entry `vexflow/bravura` carries it |
| [@vexflow-fonts/bravura](https://www.npmjs.com/package/@vexflow-fonts/bravura) | 1.0.2 | SIL Open Font Licence 1.1 (`LICENSE-Bravura`) | `metadata.json`, the SMuFL metadata of Bravura 1.392: the width, box and anchors of every sign, and the thickness of the lines an engraver draws; and `bravura.otf`, the font itself, whose outlines a drawing takes before it leaves Plicea |
| [opentype.js](https://www.npmjs.com/package/opentype.js) | 2.0.2 | MIT (`LICENSE-opentype`) | The reading of `bravura.otf`, so every sign of a drawing can be written as the path of its outline (`client/outline.ts`) |

Bravura is made by Steinberg Media Technologies GmbH and is published under the SIL Open Font Licence 1.1, whose text `LICENSE-Bravura` is, as the package carries it. VexFlow's own licence text is `LICENSE-VexFlow` and opentype.js's is `LICENSE-opentype`, as the packages carry them.

| File | SHA-256 |
| --- | --- |
| `LICENSE-VexFlow` | `acc05955a692d24c52b316c692e7609623be20dcb98956d24923ba63578d8339` |
| `LICENSE-Bravura` | `eaf7e8faffbe4e404fc19e625c89cef03992dc736051ae7e2fefe205cd6c93db` |
| `@vexflow-fonts/bravura/metadata.json` | `5c18a034a857c69be2720fe0cab655a17df934556b51925690789d5530c9881c` |
| `@vexflow-fonts/bravura/bravura.otf` | `dca2d90c88437a701b1c2e71fa54e76f9fa41d7deee935d74dc871ea66ecfdd2` |
| `LICENSE-opentype` | `a5b87c9bc191e7f9c06b07bd7cbbed3ed846dfdb50e859484b2c245aa1ab2e61` |

What it does not do: it draws one system at the places it is given and decides none of them (where a system breaks, how far apart notes stand and where a slur bends are the engraver's of the tool that uses it); it draws Bravura's signs as text in that font, so a page shows them once the font is loaded, and turns them into outlines only when a drawing is saved (`outline`); and it does not make a PDF, which library-pdf does.
