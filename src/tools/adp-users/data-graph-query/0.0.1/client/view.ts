/* What the page knows of the tool Graph query before it opens: the ways it shows in and what it says on its cards. The tool
   itself (opened.ts) is loaded the first time an item of it is opened, so that a page loads no tool it does not open. */
import { later, type KeptView } from '../../../../../core/client/portal/tool/kit';
import type { GraphQueryDocument } from '../document';

export const view = later(() => import('./opened.tsx'));

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'graph', 'table'] as const;

/* whether what it finds shows as a table or as a graph is kept in the query itself */
export const kept: KeptView<GraphQueryDocument> = {
  among: ['graph', 'table'],
  of: doc => doc?.shows ?? 'table',
  set: (doc, view) => void (doc.shows = view === 'graph' ? 'graph' : 'table'),
  empty: () => ({ text: '' }),
};
