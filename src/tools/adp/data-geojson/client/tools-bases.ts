/* The base layer a map shows as the Settings of GeoJSON data say (page Maps), and the menu that chooses one; the layers
   themselves are the library geo's (_lib/geo/bases.ts). */
import type { MenuEntry, ToolHost } from '../../../../client/common/tool/kit';
import { baseOf, BASES, DEFAULT_BASE, OWN_BASE, ownTiles, type BaseLayer } from '../../_lib/geo/bases';
import { kind as geodata } from '../disk/tools-kind';

/* what the Settings say of maps, as the tool of GeoJSON data has them */
const said = (host: ToolHost, key: string): string => String(host.window.setting(geodata.name, key) ?? '');
/* the base layer a map shows: the one it chose itself, else the one the Settings say */
export const baseFor = (host: ToolHost, own?: string): BaseLayer =>
  baseOf(own || said(host, 'base') || DEFAULT_BASE, { tiles: said(host, 'tiles'), credit: said(host, 'credit') });
/* The menu of the base layers a map can show, the one it shows checked: each of the list, the tiles of a person's own
   where the Settings name them, and the Settings themselves; choose is told the one that is chosen, and nothing for
   what the Settings say. */
export function basesMenu(
  host: ToolHost,
  shows: BaseLayer,
  chose: string | undefined,
  choose: (id: string | undefined) => void,
): MenuEntry[] {
  const own = ownTiles(said(host, 'tiles'));
  return [
    { heading: 'Base layer' },
    {
      label: 'As the Settings say',
      sub: baseFor(host).label,
      checked: !chose,
      action: () => choose(undefined),
    },
    '-',
    ...BASES.map((base): MenuEntry => ({
      label: base.label,
      checked: !!chose && shows.id === base.id,
      action: () => choose(base.id),
    })),
    {
      label: 'Your own tiles',
      checked: !!chose && shows.id === OWN_BASE,
      disabled: own ? false : 'Name the address of your own tiles in Settings, Maps',
      action: () => choose(OWN_BASE),
    },
  ];
}
