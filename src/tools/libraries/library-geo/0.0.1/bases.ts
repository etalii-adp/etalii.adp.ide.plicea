/* The base layers a map can be drawn over, the same in GeoJSON data and on a map view: the tiles of OpenStreetMap, in
   the colors of the application or in their own, the topographic map of OpenTopoMap, the humanitarian style of
   OpenStreetMap France, nothing at all, or tiles of a person's own. Each is only one whose tiles may be used by a site
   of this kind with the credit it asks for, shown on the map; a map that is asked for tiles past the levels a server
   draws stops zooming there. Which one a map shows is the Settings' (Maps), where a map view does not choose one of its
   own, and the tiles of a person's own are named there by the address of a tile, with {z}, {x} and {y} in it. */
import type { ToolSetting } from '../../../../core/client/portal/tool/kit';
import { ZOOM } from './geo';
import { nth } from '../../../../core/platform/present';

/* a base layer: what it is called, the address of a tile at a level, the credit on the map and where it leads, whether
   the tiles are drawn in the colors of the application (--map-tiles), and the closest level there are tiles of */
export interface BaseLayer {
  id: string;
  label: string;
  tile?: (level: number, x: number, y: number) => string;
  credit?: { text: string; href?: string } | undefined;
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
    id: 'osm-colors',
    label: 'OpenStreetMap, own colors',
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

/* the ids of every base layer a map can choose: those of the list, and the tiles of a person's own */
export const BASE_IDS: readonly string[] = [...BASES.map(base => base.id), OWN_BASE];

/* The address of a tile of a person's own as it can be used: https, and with {z}, {x} and {y} in it, which name the
   level and the tile. Anything else is no address of tiles. */
export function ownTiles(address: string): BaseLayer['tile'] | undefined {
  const said = address.trim();
  if (!/^https:\/\/[^\s"'<>]+$/.test(said) || !['{z}', '{x}', '{y}'].every(part => said.includes(part))) {
    return;
  }
  return (z, x, y) => said.replaceAll('{z}', String(z)).replaceAll('{x}', String(x)).replaceAll('{y}', String(y));
}

/* what a base layer was called in the settings of before 2027 */
const FORMER_BASES: Readonly<Record<string, string>> = { 'osm-colours': 'osm-colors' };

/* The base layer that is chosen: one of the list, or the tiles of a person's own where those are chosen and their
   address can be used; else the one that shows where nothing is chosen. */
export function baseOf(chosen: string | undefined, own: { tiles: string; credit: string }): BaseLayer {
  if (chosen === OWN_BASE) {
    const tile = ownTiles(own.tiles);
    if (tile) {
      return {
        id: OWN_BASE,
        label: 'Your own tiles',
        tile,
        credit: own.credit.trim() ? { text: own.credit.trim() } : undefined,
        tinted: false,
        most: ZOOM.most,
      };
    }
  }
  return BASES.find(base => base.id === (FORMER_BASES[chosen ?? ''] ?? chosen)) ?? nth(BASES, 0);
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
