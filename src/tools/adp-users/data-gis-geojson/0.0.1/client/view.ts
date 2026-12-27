/* Designer: GeoJSON data. The features of a collection are managed here: the Toolbox draws them on the map, and moves,
   reshapes and takes them away, the button under the table adds a point, and the Properties change and remove the one
   that is marked. */
import { h, type VNode } from 'preact';
import type { GeoDocument, Position } from '../document';
import { GeoData } from './view.tsx';
import {
  type Item,
  type MenuEntry,
  type PropGroup,
  type Shown,
  toolBy,
  type Tool,
  type ToolHost,
} from '../../../../../core/client/common/tool/kit';
import type { MapTogether } from '../../../../libraries/library-geo/0.0.1/client/public';
import { featureSheet, DRAW_WAYS } from '../../../../libraries/library-geo/0.0.1/client/public';
import { boxOf, addDrawn, erase, BASE_SETTINGS } from '../../../../libraries/library-geo/0.0.1/public';
import { baseChoice, baseFor, basesMenu } from './bases';
import { nonEmpty } from '../../../../../core/platform/present';

/* Adds a point to a collection, in the middle of what it has, and says what it is called as an element: what the button
   under the table adds. A collection that has nothing gets it where longitude and latitude are 0. */
function addPoint(doc: GeoDocument): string {
  const box = boxOf(doc.features);
  const at: Position = box ? [(box.west + box.east) / 2, (box.south + box.north) / 2] : [0, 0];
  return `f.${addDrawn(doc, { type: 'Point', coordinates: at })}`;
}

const togetherOf = (host: ToolHost, item: Item): MapTogether => ({
  presence: () => host.collaboration.presence(item),
  watch: changed => host.collaboration.watch(item, changed),
  report: what => {
    host.collaboration.report(item, what);
  },
  follow: id => {
    host.collaboration.follow(item, id);
  },
});
/* the context menu of a feature (Link, with an item of another document) and of the map (Collaborate, where the page
   offers it); element is the feature's ('f.' and its id), or '' for the map. False where there is nothing to offer. */
const menuOf =
  (host: ToolHost, item: Item) =>
  (x: number, y: number, element: string): boolean => {
    const link = element.startsWith('f.')
      ? host.links.entry(item, element.slice(2), host.hierarchy.lockedWhy(item) ?? null)
      : null;
    const offer: MenuEntry | null = host.collaboration.offer(item);
    const entries = [link, offer].filter((one): one is MenuEntry => !!one);
    if (!entries.length) {
      return false;
    }
    host.shell.menu(entries, x, y);
    return true;
  };

export const view: Tool = toolBy(host =>
  host.shell.editor<GeoDocument>({
    View: (shown: Shown<GeoDocument>): VNode =>
      h(GeoData, {
        ...shown,
        host,
        colour: host.hierarchy.kind(shown.item.kind).colour,
        together: togetherOf(host, shown.item),
        menu: menuOf(host, shown.item),
        showMap: () => {
          host.shell.openDoc(shown.item, 'map');
        },
        /* the base layer GeoJSON data shows is chosen in this browser alone: the data is GeoJSON and keeps nothing else */
        base: baseFor(host, host.shell.looked(baseLook(shown.item.id)) as string | undefined),
        chooseBase: (x: number, y: number) => {
          const chose = host.shell.looked(baseLook(shown.item.id)) as string | undefined;
          host.shell.menu(
            basesMenu(host, baseFor(host, chose), chose, id => {
              host.shell.look(baseLook(shown.item.id), id ?? null);
              host.shell.redraw({ view: true, sheet: true });
            }),
            x,
            y,
          );
        },
        add: () => {
          let made = '';
          void shown.change(
            doc => {
              made = addPoint(doc);
            },
            () => made,
          );
        },
      }) as VNode,
    empty: () => ({ type: 'FeatureCollection', features: [] }),
    onto: 'the data',
    /* the Toolbox draws features on the map, and moves, reshapes and takes away what is there (tools-draw.ts) */
    ways: DRAW_WAYS,
    /* several can be selected: every feature by Select All, and Delete takes what is selected away */
    selection: {
      all: doc => doc.features.map(feature => `f.${feature.id}`),
      remove: (doc, elements) => {
        erase(
          doc,
          elements.filter(element => element.startsWith('f.')).map(element => element.slice(2)),
        );
      },
    },
    sheet: (doc, element, sheets) => (element.startsWith('f.') ? featureSheet(doc, element.slice(2), sheets) : null),
  }),
);

/* the settings of maps, which a map view reads too: the base layer, and the tiles of a person's own */
export const settings = BASE_SETTINGS;
const baseLook = (id: string): string => `geodata.base.${id}`;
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

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'map', 'table'] as const;
