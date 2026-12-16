/* What library-designers offers the tools made of it on the pages (scripts/tool-modules.mjs, FACES): the generic forms,
   code, checks and flows, and the highlighting of code. A tool takes them from here, so that a page lends them
   from this tool's package (src/core/loader/loaded.ts, lendFaces). */
export { form } from '../form';
export { code, highlight } from '../code';
export { check } from '../check';
export { flow } from '../flow';
