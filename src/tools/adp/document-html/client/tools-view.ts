/* What the page knows of the HTML document before it opens: the ways it shows in and the small picture of its cards.
   The tool itself (tools-opened.ts), with the reader of HTML, is loaded the first time a document of it is drawn. */
import { later } from '../../../../client/common/tool/kit';

export const view = later(() => import('./tools-opened'));

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'designer'] as const;

/* the small picture on the card of an item of it on a canvas */
export { Thumb as thumb } from './tools-thumb.tsx';
