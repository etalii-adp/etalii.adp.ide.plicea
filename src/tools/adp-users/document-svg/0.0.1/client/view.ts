/* What the page knows of an SVG drawing before it opens: the ways it shows in and the small picture of its cards. Its
   text is the code editor's (SVG is XML); the drawing is the designer's (opened.tsx), which is loaded the first time an
   SVG is drawn. */
import { later } from '../../../../../core/client/common/tool/kit';

export const view = later(() => import('./opened.tsx'));

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'designer'] as const;

/* the small picture on the card of an item of it on a canvas */
export { Thumb as thumb } from './thumb.tsx';
