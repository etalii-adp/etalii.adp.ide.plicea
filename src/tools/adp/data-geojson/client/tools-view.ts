/* Designer: GeoJSON data. The features of a collection are managed here: the Toolbox draws them on the map, and moves,
   reshapes and takes them away, the button under the table adds a point, and the Properties change and remove the one
   that is marked. */
import { h, type VNode } from 'preact';
import type { GeoDocument, Position } from '../tools-document';
import { GeoData } from './tools-view.tsx';
import { capability, host } from '../../../../client/common/tool/host';
import { type Item, type MenuEntry, type Shown, toolBy, type Tool } from '../../../../client/common/tool/kit';
import type { MapTogether } from '../../_lib/geo/map';
import { featureSheet } from '../../_lib/geo/feature';
import { boxOf } from '../../_lib/geo/geo';
import { addDrawn, DRAW_WAYS, erase } from '../../_lib/geo/draw';
import { BASE_SETTINGS } from '../../_lib/geo/bases';
import { baseFor, basesMenu } from './tools-bases';

/* Adds a point to a collection, in the middle of what it has, and says what it is called as an element: what the button
   under the table adds. A collection that has nothing gets it where longitude and latitude are 0. */
function addPoint(doc: GeoDocument, shared: boolean): string {
  const box = boxOf(doc.features);
  const at: Position = box ? [(box.west + box.east) / 2, (box.south + box.north) / 2] : [0, 0];
  return `f.${addDrawn(doc, { type: 'Point', coordinates: at }, shared)}`;
}

/* what this tool needs of the page besides the core of the contract: GeoJSON data can be shared with others (spec
   102), and its map then shows what they do */
const collaborate = capability('collaborate');
const togetherOf = (item: Item): MapTogether => ({
  presence: () => collaborate.presence(item),
  watch: changed => collaborate.watch(item, changed),
  report: what => collaborate.report(item, what),
  follow: id => collaborate.follow(item, id),
});
/* the context menu of the map: Collaborate, where the page offers it */
const menuOf = (item: Item): ((x: number, y: number) => void) | undefined => {
  const offer: MenuEntry | null = collaborate.offer(item);
  return offer ? (x, y) => host.ui.menu([offer], x, y) : undefined;
};

export const view: Tool = toolBy(() =>
  host.documents.editor<GeoDocument>({
    View: (shown: Shown<GeoDocument>): VNode =>
      h(GeoData, {
        ...shown,
        colour: host.catalogue.kind(shown.item.kind).colour,
        together: togetherOf(shown.item),
        menu: menuOf(shown.item),
        shared: !!collaborate.presence(shown.item),
        showMap: () => host.open.openDoc(shown.item, 'map'),
        /* the base layer GeoJSON data shows is chosen in this browser alone: the data is GeoJSON and keeps nothing else */
        base: baseFor(host.window.looked(baseLook(shown.item.id)) as string | undefined),
        chooseBase: (x: number, y: number) => {
          const chose = host.window.looked(baseLook(shown.item.id)) as string | undefined;
          host.ui.menu(
            basesMenu(baseFor(chose), chose, id => {
              host.window.look(baseLook(shown.item.id), id ?? null);
              host.window.redraw();
            }),
            x,
            y,
          );
        },
        add: () => {
          let made = '';
          void shown.change(
            doc => {
              made = addPoint(doc, !!collaborate.presence(shown.item));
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
      remove: (doc, elements) =>
        erase(
          doc,
          elements.filter(element => element.startsWith('f.')).map(element => element.slice(2)),
        ),
    },
    sheet: (doc, element, sheets) => (element.startsWith('f.') ? featureSheet(doc, element.slice(2), sheets) : null),
  }),
);

/* the settings of maps, which a map view reads too: the base layer, and the tiles of a person's own */
export const settings = BASE_SETTINGS;
const baseLook = (id: string): string => `geodata.base.${id}`;

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'map', 'table'] as const;
