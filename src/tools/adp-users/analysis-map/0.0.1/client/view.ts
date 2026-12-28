/* What the page knows of the tool Map view before it opens: the ways it shows in and what it says on its cards. The tool
   itself (opened.ts) is loaded the first time an item of it is opened, so that a page loads no tool it does not open. */
import { later, type KeptView } from '../../../../../core/client/portal/tool/kit';
import type { MapDocument } from '../document';

export const view = later(() => import('./opened.tsx'));

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'table', 'map'] as const;

/* whether it shows as a map or as a table is kept in the map view itself */
export const kept: KeptView<MapDocument> = {
  among: ['table', 'map'],
  of: doc => doc?.shows ?? 'map',
  set: (doc, view) => void (doc.shows = view === 'table' ? 'table' : 'map'),
  empty: () => ({ layers: [] }),
};
