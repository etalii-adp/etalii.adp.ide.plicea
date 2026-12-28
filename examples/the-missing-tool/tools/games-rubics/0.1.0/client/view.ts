/* What the page knows of Rubics Cube solver before it opens: the ways it shows in. Its page (opened.tsx) is loaded the
   first time an item of it is opened. */
import { later } from '../../../../../core/client/portal/tool/kit';

export const view = later(() => import('./opened.tsx'));
/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'designer'] as const;
