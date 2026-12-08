/* Diagram: map views. A map shows layers over the map of OpenStreetMap; a layer shows the features of GeoJSON data of
   the project, as far as its filter keeps them. The layers are managed here: the Toolbox adds one, the box on the map
   shows and hides them, and the Properties change, order and remove the one that is marked. A feature that is clicked
   shows in the Properties as its data has it; the data itself is where it is changed. */
import { h, type VNode } from 'preact';
import { free } from '../../data-knowledge-graph/client/tools-view.tsx';
import type { MapDocument, MapLayer } from '../tools-document';
import { COLOURS, MapView } from './tools-view.tsx';
import { host } from '../../../../client/common/tool/host';
import {
  Waiting,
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
import type { MapAt } from '../../data-geojson/client/tools-map';
import { geoItems, readLayers } from './tools-layers';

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
        where: left.has(item.id) ? (left.get(item.id) ?? null) : opens,
        remember: where => void left.set(item.id, where),
      }) as VNode;
    },
    empty: () => ({ layers: [] }),
    onto: 'the map',
    offers: [{ title: 'Map', entries: [{ id: 'layer', label: 'Layer', icon: 'layers', colour: 'green' }] }],
    /* a layer that is added goes over the others, and shows the first data of the project no layer shows yet */
    add: doc => {
      const shows = doc.layers.map(layer => layer.data);
      const data = geoItems().find(item => !shows.includes(item.id));
      doc.layers.unshift({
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
