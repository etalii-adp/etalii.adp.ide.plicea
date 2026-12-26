/* What library-designers offers the tools made of it on the pages (scripts/tool-modules.mjs, FACES): the generic forms,
   code, checks and flows, the highlighting of code and the pieces a grammar makes of a text. A tool takes them from here, so that a page lends them
   from this tool's package (src/core/loader/loaded.ts, lendFaces). */
export { form } from '../form';
export { code, highlight, piecesOf, type Piece } from '../code';
export { check } from '../check';
export { flow } from '../flow';
