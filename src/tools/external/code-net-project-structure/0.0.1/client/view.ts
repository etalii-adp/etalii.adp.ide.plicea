/* What the page knows of the tool before it opens: the ways it shows in and the small picture of its cards. The tool
   itself (opened.ts) is loaded the first time an item of it is opened, so that a page loads no tool it does not
   open. */
import { later } from '../../../../../core/client/common/tool/kit';

export const view = later(() => import('./opened.tsx'));
/* the same on the .csproj of a project it was added to */
export const ofProject = later(() => import('./opened.tsx').then(({ ofProject: shown }) => ({ view: shown })));

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'structure'] as const;

/* the small picture on the card of an item of it on a canvas */
export { Thumb as thumb } from './thumb.tsx';
