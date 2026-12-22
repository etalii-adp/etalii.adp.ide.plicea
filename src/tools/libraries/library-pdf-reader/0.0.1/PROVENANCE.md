# What library-pdf-reader is made of

The tool reads and draws PDF files with one package of npm, and one of fonts, which Plicea's `package.json` names at exact versions and which no page loads until a PDF file is opened.

| Part | Version | Licence | What it gives |
| --- | --- | --- | --- |
| [pdfjs-dist](https://www.npmjs.com/package/pdfjs-dist) (PDF.js) | 6.5.438 | Apache-2.0 (`LICENSE-PDFJS`) | The reading of a PDF file, the drawing of its pages and the pieces of text on them |
| OpenJPEG, as pdfjs-dist carries it | 6.5.438 | BSD-2-Clause (`LICENSE-OpenJPEG`) | Pictures in JPEG 2000, as WebAssembly |
| PDFium's JBIG2 decoder, as pdfjs-dist carries it | 6.5.438 | BSD-3-Clause (`LICENSE-JBIG2`) | Scanned pages in JBIG2, as WebAssembly |
| qcms, as pdfjs-dist carries it | 6.5.438 | MIT (`LICENSE-qcms`) | Colour profiles, as WebAssembly |
| Foxit's standard fonts, as pdfjs-dist carries them | 6.5.438 | BSD-3-Clause (`LICENSE-Foxit`) | The letters of Times, Courier, Symbol and Dingbats where a file names them and does not hold them |
| [Arimo](https://www.npmjs.com/package/@expo-google-fonts/arimo) | 0.4.3 | OFL-1.1 (`LICENSE-Arimo`) | The letters of Helvetica and Arial where a file names them and does not hold them |

PDF.js comes with Liberation Sans 1.07 for Helvetica and Arial, which is under the GNU General Public License with exceptions. It is left out, and PDF.js is given Arimo in its place, whose letters are as wide.

The licence texts are as the packages carry them.

| File | SHA-256 |
| --- | --- |
| `LICENSE-Arimo` | `11cce536cd2f3864d767003af5dcd739e2e15818cf2279b6175edeadd3960992` |
| `LICENSE-Foxit` | `b578cdd2345840ada550bd12519533812320d5f1d21cf4c1c7e1b1b0a31c98b7` |
| `LICENSE-JBIG2` | `9e66b7f1b934a28b37f3bc4dac97915de1674271e79a0a88182a18ed9731b4d1` |
| `LICENSE-OpenJPEG` | `a6af136f3e15038a666b61f376612a07d9a4e48cb7c01adbf3e33b3f14ab49b6` |
| `LICENSE-PDFJS` | `0d542e0c8804e39aa7f37eb00da5a762149dc682d7829451287e11b938e94594` |
| `LICENSE-qcms` | `36d847ae882f6574ebc72f56a4f354e4f104fde4a584373496482e97d52d31bc` |

What it does not do: it opens no file that is locked with a password; it changes no PDF file, fills in no form and runs no script of a file; and it has none of PDF.js's tables of Chinese, Japanese and Korean characters, so text in those scripts may be missing where a file neither holds its fonts nor says which characters they stand for. A page that is a picture alone, as a scan is, is shown and has no text to mark.
