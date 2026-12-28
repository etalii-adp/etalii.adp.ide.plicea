/* What the page knows of the Tool builder before it opens: the ways it shows in and the small picture of its cards. The
   page itself is loaded the first time an .adpt file is opened. */
import { later } from '../../../../../core/client/portal/tool/kit';

export const view = later(() => import('./screens/page.tsx'));

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'designer'] as const;

/* the small picture on the card of an item of it on a canvas */
export { Thumb as thumb } from './thumb.tsx';
