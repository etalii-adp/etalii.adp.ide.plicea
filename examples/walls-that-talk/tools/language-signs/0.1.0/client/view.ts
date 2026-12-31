/* What the page knows of Sign by Sign before it opens: the ways it shows in. Its page (opened.tsx) is loaded the first
   time an item of it is opened. */
import { later } from '../../../../../core/client/portal/tool/kit';

export const view = later(() => import('./opened.tsx'));
/* the ways it shows, in the order of their buttons: the text of the file, the signs and rules, and the texts that are
   read and written, which it opens in */
export const shows = ['text', 'designer', 'diagram'] as const;
