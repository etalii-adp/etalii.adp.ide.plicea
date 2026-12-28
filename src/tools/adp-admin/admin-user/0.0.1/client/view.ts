/* What the page knows of the tool User before it opens: the ways it shows in and what it says on its cards. The tool
   itself (opened.ts) is loaded the first time an item of it is opened, so that a page loads no tool it does not open. */
import { later } from '../../../../../core/client/portal/tool/kit';

export const view = later(() => import('./opened.tsx'));

/* the way it shows beside the text of its .adp and the table of its workspaces: the one it opens in */
export const shows = ['form'] as const;
