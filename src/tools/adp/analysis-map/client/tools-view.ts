/* Diagram: map views. A map shows layers over the map of OpenStreetMap; a layer shows the features of GeoJSON data of
   the project, as far as its filter keeps them. The layers are managed here: the Toolbox adds one, the box on the map
   shows and hides them, and the Properties change, order and remove the one that is marked. A feature that is clicked
   shows in the Properties as its data has it; the data itself is where it is changed. */
import { h, type VNode } from 'preact';
import { free } from '../../data-knowledge-graph/client/tools-view.tsx';
import { newLayerId, type MapDocument, type MapLayer } from '../tools-document';
import { COLOURS, MapView } from './tools-view.tsx';
import { capability, host } from '../../../../client/common/tool/host';
import {
  Waiting,
  type Item,
  type MenuEntry,
  choice,
  removes,
  typed,
  type KeptView,
  type PropField,
  type PropRow,
  type Shown,
  toolBy,
  type Tool,
} from '../../../../client/common/tool/kit';
/* what a map reads of its layers, and the sheet of a feature, which is the data's */
import { featureSheet } from '../../data-geojson/client/tools-feature';
import type { MapAt, MapEdit, MapTogether } from '../../data-geojson/client/tools-map';
import { addDrawn, DRAW_WAYS, emptyCollection, erase, reshape } from '../../data-geojson/client/tools-draw';
import type { GeoDocument } from '../../data-geojson/tools-document';
import { baseFor, basesMenu } from '../../data-geojson/client/tools-bases';
import type { ReadLayer } from './tools-layers';
import { geoItems, readLayers } from './tools-layers';

/* what this tool needs of the page besides the core of the contract: a map view can be shared with others (spec 102),
   with the GeoJSON data its layers show, and its map then shows what they do */
const collaborate = capability('collaborate');
const togetherOf = (item: Item): MapTogether => ({
  presence: () => collaborate.presence(item),
  watch: changed => collaborate.watch(item, changed),
  report: what => collaborate.report(item, what),
  follow: id => collaborate.follow(item, id),
});

/* The features a map view draws are changed in the GeoJSON data of their layers, each change one command of that data:
   a drawing goes to the layer that is marked, or that a marked feature is of, and else to the first layer that shows
   data that can be changed, one without a filter before one with. A layer whose data cannot be changed draws nothing new and moves nothing. */
const changeable = (read: ReadLayer | undefined): read is ReadLayer & { item: NonNullable<ReadLayer['item']> } =>
  !!read?.item &&
  !!read.data &&
  !read.layer.hidden &&
  !host.items.lockedWhy(read.item) &&
  !host.items.unwritable(read.item);
const editOf = (shown: Shown<MapDocument>, layers: readonly ReadLayer[]): MapEdit | undefined => {
  if (shown.locked) return undefined;
  const of = (element: string): { read: ReadLayer; id: string } | undefined => {
    const [, place, ...id] = element.split('.');
    const read = layers[Number(place)];
    return changeable(read) ? { read, id: id.join('.') } : undefined;
  };
  /* a change of the data of a layer, after which the map is drawn again, as the page draws only the Explorer and the
     Properties again after the change of another item's document */
  const data = (read: ReadLayer, by: (doc: GeoDocument) => void): Promise<unknown> =>
    host.documents.edit<GeoDocument>(read.item!, emptyCollection(), by).then(() => host.window.redraw());
  return {
    way: shown.way ?? '',
    can: key => !!of(`${key}.x`),
    draw: geometry => {
      const marked = /^[lf]\.(\d+)/.exec(shown.picked);
      const onto = [
        marked ? layers[Number(marked[1])] : undefined,
        ...layers.filter(read => !read.layer.filter?.trim()),
        ...layers,
      ].find(changeable);
      if (!onto) {
        host.ui.toast('Add a layer that shows GeoJSON data to draw on this map.');
        return;
      }
      let made = '';
      const shared = !!collaborate.presence(shown.item);
      void data(onto, doc => void (made = addDrawn(doc, geometry, shared))).then(() => {
        if (made) shown.pick(`f.${onto.at}.${made}`);
        /* what a filter keeps from the map is in the data all the same: a new user is told where it went */
        if (made && onto.layer.filter?.trim())
          host.ui.toast(
            `It was added to ${onto.item.name}; the filter of the layer ${onto.layer.name} may keep it off the map.`,
          );
      });
    },
    reshape: (element, geometry) => {
      const found = of(element);
      if (found) void data(found.read, doc => reshape(doc, found.id, geometry));
    },
    erase: element => {
      const found = of(element);
      if (!found) return;
      if (shown.picked === element) shown.pick('');
      void data(found.read, doc => erase(doc, [found.id]));
    },
  };
};

/* where a person left each map that showed, by the id of its item, for as long as the page is there */
const left = new Map<string, MapAt | null>();
const arrives = (): void => host.window.redraw();

export const view: Tool = toolBy(() =>
  host.documents.editor<MapDocument>({
    View: (shown: Shown<MapDocument>): VNode => {
      const { item, doc } = shown;
      const layers = doc ? readLayers(doc, shown.named, arrives) : [];
      if (!layers) return h(Waiting, { key: item.id }) as VNode;
      const opens: MapAt | null =
        doc?.at && doc.zoom !== undefined ? { at: [doc.at[0], doc.at[1]], zoom: doc.zoom } : null;
      return h(MapView, {
        ...shown,
        layers,
        edit: editOf(shown, layers),
        together: togetherOf(item),
        /* the context menu of the map: Collaborate, where the page offers it */
        menu: ((offer: MenuEntry | null) =>
          offer ? (x: number, y: number) => host.ui.menu([offer], x, y) : undefined)(collaborate.offer(item)),
        base: baseFor(doc?.base),
        /* the base layer is the map view's own, kept in it, where it chooses one */
        chooseBase: (x: number, y: number) =>
          host.ui.menu(
            basesMenu(baseFor(doc?.base), doc?.base, id => void shown.change(doc => void (doc.base = id))),
            x,
            y,
          ),
        where: left.has(item.id) ? (left.get(item.id) ?? null) : opens,
        remember: where => void left.set(item.id, where),
      }) as VNode;
    },
    empty: () => ({ layers: [] }),
    onto: 'the map',
    /* the Toolbox draws features in the data of a layer, and moves, reshapes and takes away what it shows */
    ways: DRAW_WAYS,
    offers: [{ title: 'Map', entries: [{ id: 'layer', label: 'Layer', icon: 'layers', colour: 'green' }] }],
    /* a layer that is added goes over the others, and shows the first data of the project no layer shows yet */
    add: doc => {
      const shows = doc.layers.map(layer => layer.data);
      const data = geoItems().find(item => !shows.includes(item.id));
      doc.layers.unshift({
        id: newLayerId(),
        name: free(
          data?.name ?? 'New layer',
          doc.layers.map(layer => layer.name),
        ),
        data: data?.id,
        colour: COLOURS[doc.layers.length % COLOURS.length],
      });
      return 'l.0';
    },
    sheet: (doc, element, sheets) => {
      const { change, locked, named } = sheets;
      const [what, place, ...rest] = element.split('.');
      const at = Number(place);
      const layer = doc.layers[at];
      if (!layer) return null;
      const read = readLayers(doc, named, arrives)?.[at];
      if (what === 'f')
        return read?.data && read.item
          ? featureSheet(
              read.data,
              rest.join('.'),
              { item: read.item, named: () => undefined, change: () => Promise.resolve(), locked: true },
              layer.name,
            )
          : null;
      const mine = (doc: MapDocument): MapLayer => doc.layers[at];
      const tick = (on: boolean, set: (layer: MapLayer, on: boolean) => void): PropField => ({
        field: on ? 'true' : '',
        tick: true,
        lock: locked,
        set: to => void change(doc => set(mine(doc), !!to)),
      });
      /* puts the layer one place higher or lower, and keeps it marked */
      const put = (by: number) => (): void =>
        void change(doc => void doc.layers.splice(at + by, 0, ...doc.layers.splice(at, 1)), `l.${at + by}`);
      const order: PropRow[] = [];
      if (at > 0) order.push(['', { action: 'Move up', icon: 'up', run: put(-1) }]);
      if (at < doc.layers.length - 1) order.push(['', { action: 'Move down', icon: 'down', run: put(1) }]);
      return {
        icon: 'layers',
        colour: layer.colour,
        title: layer.name,
        subtitle: 'Layer',
        groups: [
          [
            'Layer',
            [
              ['Name', typed(layer.name, name => void change(doc => void (mine(doc).name = name || 'Layer')), locked)],
              [
                'Data',
                choice(
                  named(layer.data)?.id ?? '',
                  [['', 'Nothing'], ...geoItems().map((item): [string, string] => [item.id, item.name])],
                  id => void change(doc => void (mine(doc).data = id || undefined)),
                  locked,
                ),
              ],
              [
                'Colour',
                choice(layer.colour, COLOURS, colour => void change(doc => void (mine(doc).colour = colour)), locked),
              ],
              ['Shown', tick(!layer.hidden, (layer, on) => void (layer.hidden = on ? undefined : true))],
              ['Names', tick(!!layer.labels, (layer, on) => void (layer.labels = on || undefined))],
            ],
          ],
          [
            'Filter',
            [
              [
                'Keeps',
                typed(
                  layer.filter ?? '',
                  text => void change(doc => void (mine(doc).filter = text.trim() || undefined)),
                  locked,
                  true,
                ),
              ],
              read?.wrong
                ? ['Wrong', read.wrong, true]
                : ['Shows', read ? `${read.kept.length} of ${read.all.length} features` : ''],
            ],
          ],
          !locked && order.length > 0 && ['Order', order],
          removes('layer', () => void change(doc => void doc.layers.splice(at, 1), ''), locked),
        ],
      };
    },
  }),
);

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'table', 'map'] as const;
/* whether it shows as a map or as a table is kept in the map view itself */
export const kept: KeptView<MapDocument> = {
  among: ['table', 'map'],
  of: doc => doc?.shows ?? 'map',
  set: (doc, view) => void (doc.shows = view === 'table' ? 'table' : 'map'),
  empty: () => ({ layers: [] }),
};
