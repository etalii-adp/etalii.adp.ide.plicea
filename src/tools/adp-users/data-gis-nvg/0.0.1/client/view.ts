/* What the page knows of NATO Vector Graphics data before it opens: the ways it shows in, and what the Properties say
   of it beside what they say of every item. The tool itself (opened.tsx), with the reader of NVG, is loaded the first
   time a document of it is drawn. */
import { later, type Item, type PropGroup, type ToolHost } from '../../../../../core/client/portal/tool/kit';
import { baseChoice } from '../../../data-gis-geojson/0.0.1/client/public';
import { chooseBase } from './map/base';
import { nonEmpty } from '../../../../../core/platform/present';

export const view = later(() => import('./opened.tsx'));

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'table', 'map'] as const;

/* what the Properties say of NATO Vector Graphics data beside what they say of every item: the base layer its map shows,
   chosen as GeoJSON data's is, on the same row; kept in its entry */
export const properties = (item: Item, host: ToolHost): PropGroup => [
  'Map',
  [
    [
      'Base layer',
      baseChoice(
        host,
        nonEmpty(item.entryKeys?.base),
        id => {
          chooseBase(host, item, id);
        },
        !!host.hierarchy.lockedWhy(item),
      ),
    ],
  ],
];
