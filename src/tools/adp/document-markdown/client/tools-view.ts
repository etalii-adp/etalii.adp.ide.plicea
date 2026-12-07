/* What the page knows of the Markdown document before it opens: the ways it shows in and the small picture of its
   cards. The tool itself (tools-opened.ts), with the reader of Markdown, is loaded the first time a document of it is
   drawn. */
import { later } from '../../../../client/common/tool/kit';

export const view = later(() => import('./tools-opened'));

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'rich'] as const;

/* the small picture on the card of an item of it on a canvas */
export { Thumb as thumb } from './tools-thumb.tsx';
