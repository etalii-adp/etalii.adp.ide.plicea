/* The base layers a map can be drawn over, the same in GeoJSON data and on a map view: the tiles of OpenStreetMap, in
   the colours of the application or in their own, the topographic map of OpenTopoMap, the humanitarian style of
   OpenStreetMap France, nothing at all, or tiles of a person's own. Each is only one whose tiles may be used by a site
   of this kind with the credit it asks for, shown on the map; a map that is asked for tiles past the levels a server
   draws stops zooming there. Which one a map shows is the Settings' (Maps), where a map view does not choose one of its
   own, and the tiles of a person's own are named there by the address of a tile, with {z}, {x} and {y} in it. */
import type { MenuEntry, ToolSetting } from '../../../../client/common/tool/kit';
import { host } from '../../../../client/common/tool/host';
import { kind as geodata } from '../disk/tools-kind';
import { ZOOM } from './tools-geo';

/* a base layer: what it is called, the address of a tile at a level, the credit on the map and where it leads, whether
   the tiles are drawn in the colours of the application (--map-tiles), and the closest level there are tiles of */
export interface BaseLayer {
  id: string;
  label: string;
  tile?: (level: number, x: number, y: number) => string;
  credit?: { text: string; href?: string };
  tinted: boolean;
  most: number;
}

const OSM_CREDIT = { text: '© OpenStreetMap contributors', href: 'https://www.openstreetmap.org/copyright' };
/* the one that shows where nothing else is chosen */
export const DEFAULT_BASE = 'osm';
/* the one a person's own tiles are */
export const OWN_BASE = 'own';
export const BASES: readonly BaseLayer[] = [
  {
    id: DEFAULT_BASE,
    label: 'OpenStreetMap',
    tile: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
    credit: OSM_CREDIT,
    tinted: true,
    most: ZOOM.most,
  },
  {
    id: 'osm-colours',
    label: 'OpenStreetMap, own colours',
    tile: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
    credit: OSM_CREDIT,
    tinted: false,
    most: ZOOM.most,
  },
  {
    id: 'topo',
    label: 'OpenTopoMap',
    tile: (z, x, y) => `https://tile.opentopomap.org/${z}/${x}/${y}.png`,
    credit: {
      text: '© OpenStreetMap contributors, SRTM · style © OpenTopoMap (CC-BY-SA)',
      href: 'https://opentopomap.org/about',
    },
    tinted: false,
    most: 17,
  },
  {
    id: 'humanitarian',
    label: 'Humanitarian (OSM France)',
    tile: (z, x, y) => `https://a.tile.openstreetmap.fr/hot/${z}/${x}/${y}.png`,
    credit: {
      text: '© OpenStreetMap contributors · style HOT, hosted by OpenStreetMap France',
      href: 'https://www.openstreetmap.fr/fonds-de-carte/',
    },
    tinted: false,
    most: ZOOM.most,
  },
  { id: 'none', label: 'No base layer', tinted: false, most: ZOOM.most },
];

/* The address of a tile of a person's own as it can be used: https, and with {z}, {x} and {y} in it, which name the
   level and the tile. Anything else is no address of tiles. */
export function ownTiles(address: string): BaseLayer['tile'] | undefined {
  const said = address.trim();
  if (!/^https:\/\/[^\s"'<>]+$/.test(said) || !['{z}', '{x}', '{y}'].every(part => said.includes(part))) return;
  return (z, x, y) => said.replaceAll('{z}', String(z)).replaceAll('{x}', String(x)).replaceAll('{y}', String(y));
}

/* The base layer that is chosen: one of the list, or the tiles of a person's own where those are chosen and their
   address can be used; else the one that shows where nothing is chosen. */
export function baseOf(chosen: string | undefined, own: { tiles: string; credit: string }): BaseLayer {
  if (chosen === OWN_BASE) {
    const tile = ownTiles(own.tiles);
    if (tile)
      return {
        id: OWN_BASE,
        label: 'Your own tiles',
        tile,
        credit: own.credit.trim() ? { text: own.credit.trim() } : undefined,
        tinted: false,
        most: ZOOM.most,
      };
  }
  return BASES.find(base => base.id === chosen) ?? BASES[0];
}

/* the settings of maps, which GeoJSON data has and a map view reads (Settings, page Maps) */
export const MAPS = 'Maps';
export const BASE_SETTINGS: readonly ToolSetting[] = [
  {
    key: 'base',
    label: 'Base layer',
    kind: 'choice',
    options: [...BASES.map((base): [string, string] => [base.id, base.label]), [OWN_BASE, 'Your own tiles']],
    fallback: DEFAULT_BASE,
    page: MAPS,
  },
  {
    key: 'tiles',
    label: 'Address of your own tiles',
    kind: 'text',
    placeholder: 'https://tiles.example.org/{z}/{x}/{y}.png',
    fallback: '',
    page: MAPS,
  },
  {
    key: 'credit',
    label: 'Credit of your own tiles',
    kind: 'text',
    placeholder: '© Whose the tiles are',
    fallback: '',
    page: MAPS,
  },
];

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
