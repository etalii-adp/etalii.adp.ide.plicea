/* What the page knows of a Node.js solution before it opens: the ways it shows in and the small picture of its cards.
   Its text is the code editor's (a package.json is JSON); its workspaces, package, scripts and dependencies are the
   designer's (opened.tsx), which is loaded, with the reader of package.json files, the first time a solution is
   opened. */
import { later } from '../../../../../core/client/common/tool/kit';

export const view = later(() => import('./opened.tsx'));

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'designer'] as const;

/* the small picture on the card of an item of it on a canvas */
export { Thumb as thumb } from './thumb.tsx';
