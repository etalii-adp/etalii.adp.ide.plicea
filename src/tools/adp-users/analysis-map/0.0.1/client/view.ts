/* Diagram: map views. A map shows layers over the map of OpenStreetMap; a layer shows the features of GeoJSON data of
   the project, as far as its filter keeps them. The layers are managed here: the Toolbox adds one, the box on the map
   shows and hides them, and the Properties change, order and remove the one that is marked. A feature that is clicked
   shows in the Properties as its data has it; the data itself is where it is changed. */
import { followElements } from './follow';
import {
  COLOURS,
  type MapShown,
  editOf,
  isLeft,
  leavesAt,
  leftAt,
  menuOf,
  setBase,
  togetherOf,
  zoomStepIs,
  zoomStepOf,
} from './edit-of';
import { type VNode, h } from 'preact';
import {
  type Item,
  type KeptView,
  type PropField,
  type PropRow,
  type Shown,
  type Tool,
  type ToolHost,
  Waiting,
  choice,
  free,
  removes,
  toolBy,
  typed,
} from '../../../../../core/client/common/tool/kit';
import { type BaseLayer, hearSources, propertiesOf } from '../../../../libraries/library-geo/0.0.1/public';
import { type MapDocument, type MapLayer, newLayerId } from '../document';
import { type ReadLayer, geoItems, readLayers } from './layers';
import {
  DRAW_WAYS,
  type MapAt,
  type MapEdit,
  type MapTogether,
  featureSheet,
} from '../../../../libraries/library-geo/0.0.1/client/public';
import { baseFor, baseWrong, basesMenu } from '../../../data-gis-geojson/0.0.1/client/public';
import { type Dispatch, type StateUpdater, useEffect, useState } from 'preact/hooks';
import { nth } from '../../../../../core/platform/present';

/* the tool, drawn with the components of its template (view.tsx), which hands them in */
export const viewWith = ({ MapView }: { MapView: (props: MapShown) => VNode }): Tool =>
  toolBy(host => {
    /* a source that comes later, as the code of NATO Vector Graphics data, or that has more to show, draws the map again */
    hearSources(() => {
      host.shell.redraw();
    });
    return host.shell.editor<MapDocument>({
      View: (shown: Shown<MapDocument>): VNode => {
        const { item, doc } = shown;
        const layers = doc
          ? readLayers(
              host,
              doc,
              shown.named,
              () => {
                host.shell.redraw();
              },
              zoomStepOf(item.id),
            )
          : [];
        if (!layers) {
          return h(Waiting, { key: item.id }) as VNode;
        }
        const opens: MapAt | null =
          doc?.at && doc.zoom !== undefined ? { at: [doc.at[0], doc.at[1]], zoom: doc.zoom } : null;
        return h(MapView, {
          ...shown,
          layers,
          edit: editOf(host, shown, layers),
          together: togetherOf(host, item),
          menu: menuOf(host, item, layers),
          zoomed: (zoom: number) => {
            const step = Math.round(zoom);
            if (zoomStepOf(item.id) === step) {
              return;
            }
            zoomStepIs(item.id, step);
            host.shell.redraw();
          },
          base: baseFor(host, doc?.base),
          /* the base layer is the map view's own, kept in it, where it chooses one; one it cannot show is a warning in the
           Problems, and the map shows what the Settings say */
          baseWrong: baseWrong(host, doc?.base),
          chooseBase: (x: number, y: number) => {
            host.shell.menu(
              basesMenu(
                host,
                baseFor(host, doc?.base),
                doc?.base,
                id =>
                  void shown.change(doc => {
                    setBase(doc, id);
                  }),
              ),
              x,
              y,
            );
          },
          where: isLeft(item.id) ? (leftAt(item.id) ?? null) : opens,
          remember: where => {
            leavesAt(item.id, where);
          },
        }) as VNode;
      },
      empty: () => ({ layers: [] }),
      follow: followElements,
      onto: 'the map',
      /* the Toolbox draws features in the data of a layer, and moves, reshapes and takes away what it shows */
      ways: DRAW_WAYS,
      offers: [{ title: 'Map', entries: [{ id: 'layer', label: 'Layer', icon: 'layers', colour: 'green' }] }],
      /* a layer that is added goes over the others, and shows the first data of the project no layer shows yet */
      add: doc => {
        const shows = doc.layers.map(layer => layer.data);
        const data = geoItems(host).find(item => !shows.includes(item.id));
        doc.layers.unshift({
          id: newLayerId(),
          name: free(
            data?.name ?? 'New layer',
            doc.layers.map(layer => layer.name),
          ),
          data: data?.id,
          colour: nth(COLOURS, doc.layers.length % COLOURS.length),
        });
        return 'l.0';
      },
      sheet: (doc, element, sheets) => {
        const { change, locked, named } = sheets;
        const [what, place, ...rest] = element.split('.');
        const at = Number(place);
        const layer = doc.layers[at];
        if (!layer) {
          return null;
        }
        const read = readLayers(host, doc, named, () => {
          host.shell.redraw();
        })?.[at];
        if (what === 'f') {
          return read?.data && read.item
            ? featureSheet(
                read.data,
                rest.join('.'),
                { host, item: read.item, named: () => undefined, change: () => Promise.resolve(), locked: true },
                layer.name,
              )
            : null;
        }
        const mine = (doc: MapDocument): MapLayer => nth(doc.layers, at);
        const tick = (on: boolean, set: (layer: MapLayer, on: boolean) => void): PropField => ({
          field: on ? 'true' : '',
          tick: true,
          lock: locked,
          set: to =>
            void change(doc => {
              set(mine(doc), !!to);
            }),
        });
        /* puts the layer one place higher or lower, and keeps it marked */
        const put = (by: number) => (): void =>
          void change(doc => void doc.layers.splice(at + by, 0, ...doc.layers.splice(at, 1)), `l.${at + by}`);
        const order: PropRow[] = [];
        if (at > 0) {
          order.push(['', { action: 'Move up', icon: 'up', run: put(-1) }]);
        }
        if (at < doc.layers.length - 1) {
          order.push(['', { action: 'Move down', icon: 'down', run: put(1) }]);
        }
        return {
          icon: 'layers',
          colour: layer.colour,
          title: layer.name,
          subtitle: 'Layer',
          groups: [
            [
              'Layer',
              [
                [
                  'Name',
                  typed(layer.name, name => void change(doc => void (mine(doc).name = name || 'Layer')), locked),
                ],
                [
                  'Data',
                  choice(
                    named(layer.data)?.id ?? '',
                    [['', 'Nothing'], ...geoItems(host).map((item): [string, string] => [item.id, item.name])],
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
    });
  });

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'table', 'map'] as const;

/* whether it shows as a map or as a table is kept in the map view itself */
export const kept: KeptView<MapDocument> = {
  among: ['table', 'map'],
  of: doc => doc?.shows ?? 'map',
  set: (doc, view) => void (doc.shows = view === 'table' ? 'table' : 'map'),
  empty: () => ({ layers: [] }),
};

/* how wide the box of the layers is on the map, with the room at its sides */
export const LAYERS_WIDE = 284;

/* what MapView is drawn with (useMapView) */
export type DrawnMapView =
  | {
      stop: 0;
      up: (() => void) | undefined;
    }
  | {
      stop: 1;
      host: ToolHost;
      layers: readonly ReadLayer[];
      picked: string;
      pick: (element: string) => void;
      open: (item: Item, element?: string) => void;
      locked: boolean;
      change: (by: (doc: MapDocument) => void, pick?: string | (() => string)) => Promise<void>;
      up: (() => void) | undefined;
      edit: MapEdit | undefined;
      choose: ((way: string) => void) | undefined;
      item: Item;
      base: BaseLayer;
      chooseBase: (x: number, y: number) => void;
      together: MapTogether | undefined;
      menu: ((x: number, y: number, element: string) => void) | undefined;
      zoomed: ((zoom: number) => void) | undefined;
      at: MapAt | null;
      search: string;
      find: Dispatch<StateUpdater<string>>;
      move: (to: MapAt | null) => void;
      of: ReadLayer;
      mode: string;
      looked: string;
      properties: string[];
    };

/* what MapView shows and what its events do, worked out before it is drawn; ${tag} says which of its returns it reached */
export function useMapView({
  host,
  doc,
  shows,
  layers,
  picked,
  pick,
  open,
  locked,
  change,
  up,
  where,
  remember,
  edit,
  choose,
  item,
  base,
  baseWrong,
  chooseBase,
  together,
  menu,
  zoomed,
}: MapShown): DrawnMapView {
  const [at, take] = useState<MapAt | null>(where);
  const [search, find] = useState('');
  /* a base layer the map cannot show is listed in the Problems while it shows, and picking it there shows the Properties of the map, where another is chosen */
  useEffect(() => {
    host.problems.report(
      item,
      baseWrong
        ? [
            {
              severity: 'warning',
              message: baseWrong,
              select: () => {
                pick('');
              },
            },
          ]
        : [],
    );
  });
  useEffect(
    () => () => {
      host.problems.report(item, []);
    },
    [item.id],
  );
  if (!doc || !layers.length) {
    return { stop: 0 as const, up };
  }
  const move = (to: MapAt | null): void => {
    remember(to);
    take(to);
  };
  /* the layer the filter and the table are of: the one that is marked, the one of the feature that is marked, or the
     first */
  const marked = /^[lf]\.(\d+)/.exec(picked);
  const of = layers[marked ? Number(marked[1]) : 0] ?? nth(layers, 0);
  const mode = shows === 'table' ? 'table' : 'map';
  const looked = search.trim().toLowerCase();
  const properties = propertiesOf(of.all).filter(property => property !== 'name');
  return {
    stop: 1 as const,
    host,
    layers,
    picked,
    pick,
    open,
    locked,
    change,
    up,
    edit,
    choose,
    item,
    base,
    chooseBase,
    together,
    menu,
    zoomed,
    at,
    search,
    find,
    move,
    of,
    mode,
    looked,
    properties,
  };
}
