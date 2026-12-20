/* What the page knows of a .NET solution before it opens: the ways it shows in and the small picture of its cards. Its
   text is the code editor's (a solution file is XML); its projects, folders and configurations are the designer's (opened.tsx), which is loaded,
   with the reader of solution files, the first time a solution is opened. */
import { later } from '../../../../../core/client/common/tool/kit';

export const view = later(() => import('./opened.tsx'));

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'designer'] as const;

/* the small picture on the card of an item of it on a canvas */
export { Thumb as thumb } from './thumb.tsx';
