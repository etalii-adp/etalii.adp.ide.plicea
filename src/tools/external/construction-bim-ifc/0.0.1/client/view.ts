/* What the page knows of the tool before it opens: the ways it shows in and the small picture of its cards. The page
   itself is loaded the first time an item of it is opened. */
import { later } from '../../../../../core/client/common/tool/kit';

export const view = later(() => import('./opened.tsx'));

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'designer'] as const;

/* the small picture on the card of an item of it on a canvas */
export { Thumb as thumb } from './thumb.tsx';
