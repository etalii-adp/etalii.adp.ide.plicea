/* What the page knows of the tool before it opens: the ways it shows in and the small picture of its cards. The canvas is
   that of the library of the project structures, for the language of the tool (model/language.ts). */
import { StructureThumb, structureViews } from '../../../../libraries/library-project-structure/0.0.1/client/public';

/* the canvas, and the same on the project it was added to */
export const { view, ofProject } = structureViews(() => import('../format/language'));

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'structure'] as const;

/* the small picture on the card of an item of it on a canvas */
export const thumb = StructureThumb;
