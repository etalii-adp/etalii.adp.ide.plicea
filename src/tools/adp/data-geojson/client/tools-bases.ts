/* The base layer a map shows as the Settings of GeoJSON data say (page Maps), and the menu that chooses one; the layers
   themselves are the library geo's (_lib/geo/bases.ts). */
import type { MenuEntry } from '../../../../client/common/tool/kit';
import { host } from '../../../../client/common/tool/host';
import { baseOf, BASES, DEFAULT_BASE, OWN_BASE, ownTiles, type BaseLayer } from '../../_lib/geo/bases';
import { kind as geodata } from '../disk/tools-kind';

/* what the Settings say of maps, as the tool of GeoJSON data has them */
const said = (key: string): string => String(host.window.setting(geodata.name, key) ?? '');
/* the base layer a map shows: the one it chose itself, else the one the Settings say */
export const baseFor = (own?: string): BaseLayer =>
  baseOf(own || said('base') || DEFAULT_BASE, { tiles: said('tiles'), credit: said('credit') });
/* The menu of the base layers a map can show, the one it shows checked: each of the list, the tiles of a person's own
   where the Settings name them, and the Settings themselves; choose is told the one that is chosen, and nothing for
   what the Settings say. */
export function basesMenu(
  shows: BaseLayer,
  chose: string | undefined,
  choose: (id: string | undefined) => void,
): MenuEntry[] {
  const own = ownTiles(said('tiles'));
  return [
    { heading: 'Base layer' },
    {
      label: 'As the Settings say',
      sub: baseFor().label,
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
