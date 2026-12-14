/* What the page knows of NATO Vector Graphics data before it opens: the ways it shows in. The tool itself (opened.tsx),
   with the reader of NVG, is loaded the first time a document of it is drawn. */
import { later } from '../../../../core/client/common/tool/kit';

export const view = later(() => import('./opened'));

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'table', 'map'] as const;
