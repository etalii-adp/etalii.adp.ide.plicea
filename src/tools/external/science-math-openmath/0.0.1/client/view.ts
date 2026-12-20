/* What the page knows of an OpenMath sheet before it opens: the ways it shows in and the small picture of its cards. Its
   text is the code editor's (OpenMath is XML); its canvas of cards is the designer's (opened.tsx), which is loaded,
   with the library of mathematics and the content dictionaries, the first time a sheet is drawn. */
import { later } from '../../../../../core/client/common/tool/kit';

export const view = later(() => import('./opened.tsx'));

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'designer'] as const;

/* the small picture on the card of an item of it on a canvas */
export { Thumb as thumb } from './thumb.tsx';
