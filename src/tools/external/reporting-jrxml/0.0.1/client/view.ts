/* What the page knows of a report before it opens: the ways it shows in and the small picture of its cards. Its text is
   the code editor's (JRXML is XML); its data as a grid and the report itself are the designer's (opened.ts), which is
   loaded the first time a report is shown. */
import { later } from '../../../../../core/client/common/tool/kit';

export const view = later(() => import('./opened'));

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'table', 'designer'] as const;

/* the small picture on the card of an item of it on a canvas */
export { Thumb as thumb } from './thumb.tsx';
