/* What the page knows of the tool Web page before it opens: the ways it shows in and what it says on its cards. The tool
   itself (opened.ts) is loaded the first time an item of it is opened, so that a page loads no tool it does not open. */
import { later } from '../../../../../core/client/portal/tool/kit';
import { kind } from '../tool';

export const view = later(() => import('./opened.tsx'));

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'designer'] as const;

/* as text it is its page.html, the file its sections are in */
export const textFile = kind.stored[0];

/* the small picture on the card of an item of it on a canvas */
export { Thumb as thumb } from './thumb.tsx';
