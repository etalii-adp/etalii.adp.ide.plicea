/* What the page knows of the tool Repository before it opens: the way it shows in. The tool
   itself (opened.ts) is loaded the first time an item of it is opened, so that a page loads no tool it does not open. */
import { later } from '../../../../../core/client/portal/tool/kit';

export const view = later(() => import('./opened'));

/* the way it shows */
export const shows = ['form'] as const;
