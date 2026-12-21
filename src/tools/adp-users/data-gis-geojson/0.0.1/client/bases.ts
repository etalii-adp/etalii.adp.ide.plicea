/* The base layer a map shows as the Settings of GeoJSON data say (page Maps), the one a map chose itself in their
   place, what is wrong with that choice, and the menu and the row of the Properties that choose one; the layers
   themselves are the tool library-geo's (library-geo/bases.ts). */
import type { MenuEntry, PropField, ToolHost } from '../../../../../core/client/common/tool/kit';
import { choice } from '../../../../../core/client/common/tool/kit';
import {
  baseOf,
  BASES,
  DEFAULT_BASE,
  OWN_BASE,
  ownTiles,
  type BaseLayer,
} from '../../../../libraries/library-geo/0.0.1/public';
import { kind as geodata } from '../tool';

/* what the Settings say of maps, as the tool of GeoJSON data has them */
const said = (host: ToolHost, key: string): string => String(host.settings.setting(geodata.name, key) ?? '');
const ownOf = (host: ToolHost): { tiles: string; credit: string } => ({
  tiles: said(host, 'tiles'),
  credit: said(host, 'credit'),
});
/* the base layer the Settings say, which a map shows where it chose none */
const settled = (host: ToolHost): BaseLayer => baseOf(said(host, 'base') || DEFAULT_BASE, ownOf(host));
/* The base layer a map shows: the one it chose itself, where that is one there is, else the one the Settings say. A
   choice of a layer that is not there, or of a person's own tiles where the Settings name no address of them that can
   be used, shows what the Settings say, and baseWrong says why. */
export const baseFor = (host: ToolHost, own?: string): BaseLayer => {
  if (!own) {
    return settled(host);
  }
  const chosen = baseOf(own, ownOf(host));
  return chosen.id === own ? chosen : settled(host);
};
/* what is wrong with the base layer a map chose, for the Problems; nothing where it shows what it chose */
export function baseWrong(host: ToolHost, own?: string): string | undefined {
  if (!own || baseFor(host, own).id === own) {
    return undefined;
  }
  const instead = settled(host).label;
  return own === OWN_BASE
    ? `This map chose your own tiles as its base layer, but Settings, Maps name no https address of them with {z}, {x} and {y}; it shows ${instead}, as the Settings say.`
    : `This map chose the base layer "${own}", which is not one of ${BASES.map(base => base.id).join(', ')} or ${OWN_BASE}; it shows ${instead}, as the Settings say.`;
}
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
      sub: settled(host).label,
      checked: !chose,
      action: () => {
        choose(undefined);
      },
    },
    '-',
    ...BASES.map((base): MenuEntry => ({
      label: base.label,
      checked: !!chose && shows.id === base.id,
      action: () => {
        choose(base.id);
      },
    })),
    {
      label: 'Your own tiles',
      checked: !!chose && shows.id === OWN_BASE,
      disabled: own ? false : 'Name the address of your own tiles in Settings, Maps',
      action: () => {
        choose(OWN_BASE);
      },
    },
  ];
}
/* The row of the Properties that chooses the base layer of one map: what the Settings say, or one of the list in its
   place; choose is told the one that is chosen, and nothing for what the Settings say. A choice that is not one there
   is stays listed as it is, so that the row says what the map holds. */
export function baseChoice(
  host: ToolHost,
  chose: string | undefined,
  choose: (id: string | undefined) => void,
  locked: boolean,
): PropField {
  const options: Array<[string, string]> = [
    ['', `As the Settings say (${settled(host).label})`],
    ...BASES.map((base): [string, string] => [base.id, base.label]),
    [OWN_BASE, 'Your own tiles'],
  ];
  if (chose && !options.some(([id]) => id === chose)) {
    options.push([chose, `${chose} (unknown)`]);
  }
  return choice(
    chose ?? '',
    options,
    id => {
      choose(id || undefined);
    },
    locked,
  );
}
