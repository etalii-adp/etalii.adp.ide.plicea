/* The settings of GeoJSON data, and what the Properties say of it. */

/* the settings of maps, which a map view reads too: the base layer, and the tiles of a person's own */
import { BASE_SETTINGS } from '../../../../libraries/library-geo/0.0.1/public';
import type { Item, ToolHost, PropGroup } from '../../../../../core/client/portal/tool/kit';
import { baseChoice } from './bases';
import { nonEmpty } from '../../../../../core/platform/present';
export const settings = BASE_SETTINGS;

export const baseLook = (id: string): string => `geodata.base.${id}`;

/* what the Properties say of GeoJSON data beside what they say of every item: the base layer its map shows, chosen in
   this browser alone, as on the button beside the zoom */
export const properties = (item: Item, host: ToolHost): PropGroup => [
  'Map',
  [
    [
      'Base layer',
      baseChoice(
        host,
        nonEmpty(host.shell.looked(baseLook(item.id)) as string | undefined),
        id => {
          host.shell.look(baseLook(item.id), id ?? null);
          host.shell.redraw({ view: true, sheet: true });
        },
        false,
      ),
    ],
  ],
];
