/* What the page knows of a Jupyter notebook before it opens: the ways it shows in and the small picture of its cards.
   Its text is the code editor's (a notebook is JSON); its column of cells is the editor's (opened.tsx), which is loaded,
   with the reader of notebooks, the first time a notebook is drawn. */
import { later } from '../../../../../core/client/common/tool/kit';

export const view = later(() => import('./opened.tsx'));

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'designer'] as const;

/* the small picture on the card of an item of it on a canvas */
export { Thumb as thumb } from './thumb.tsx';
