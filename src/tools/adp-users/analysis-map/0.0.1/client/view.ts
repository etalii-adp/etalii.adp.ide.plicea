/* Diagram: map views. A map shows layers over the map of OpenStreetMap; a layer shows the features of GeoJSON data of
   the project, as far as its filter keeps them. The layers are managed here: the Toolbox adds one, the box on the map
   shows and hides them, and the Properties change, order and remove the one that is marked. A feature that is clicked
   shows in the Properties as its data has it; the data itself is where it is changed. */
import type { Dispatch, StateUpdater } from 'preact/hooks';
import { h, type VNode } from 'preact';
import { newLayerId, type MapDocument, type MapLayer, LAYER_COLOURS } from '../document';
import {
  Waiting,
  type Item,
  type MenuEntry,
  choice,
  free,
  removes,
  typed,
  type KeptView,
  type PropField,
  type PropGroup,
  type PropRow,
  type Shown,
  toolBy,
  type Tool,
  type ToolHost,
} from '../../../../../core/client/common/tool/kit';
import {
  featureSheet,
  DRAW_WAYS,
  type MapAt,
  type MapEdit,
  type MapTogether,
} from '../../../../libraries/library-geo/0.0.1/client/public';
import {
  hearSources,
  linkOf,
  type GeoEdit,
  type BaseLayer,
  propertiesOf,
} from '../../../../libraries/library-geo/0.0.1/public';
import { baseChoice, baseFor, basesMenu, baseWrong } from '../../../data-gis-geojson/0.0.1/client/public';
import { type ReadLayer, geoItems, readLayers } from './layers';
import { useState, useEffect } from 'preact/hooks';
import { present } from '../../../../../core/platform/present';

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

/* The features a map view draws are changed in the GeoJSON data of their layers, each change one command of that data:
   a drawing goes to the layer that is marked, or that a marked feature is of, and else to the first layer that shows
   data that can be changed, one without a filter before one with. A layer whose data cannot be changed draws nothing new and moves nothing. */
const changeable = (
  host: ToolHost,
  read: ReadLayer | undefined,
): read is ReadLayer & { item: NonNullable<ReadLayer['item']> } =>
  !!read?.item &&
  !!read.data &&
  !!read.source &&
  !read.layer.hidden &&
  !host.hierarchy.lockedWhy(read.item) &&
  !host.hierarchy.unwritable(read.item);

const editOf = (host: ToolHost, shown: Shown<MapDocument>, layers: readonly ReadLayer[]): MapEdit | undefined => {
  if (shown.locked) {
    return undefined;
  }
  const of = (element: string): { read: ReadLayer; id: string } | undefined => {
    const [, place, ...id] = element.split('.');
    const read = layers[Number(place)];
    return changeable(host, read) ? { read, id: id.join('.') } : undefined;
  };
  /* a change of the data of a layer, by the source of its kind (library-geo), after which the map is drawn again, as
     the page draws only the Explorer and the Properties again after the change of another item's document: data kept
     as the text of its file is changed as that text, merged with what reached it since. What the data cannot take is
     said in the Problems, and nothing is written. */
  const data = (read: ReadLayer, edit: GeoEdit): Promise<string> => {
    const { source } = read;
    const item = present(read.item, 'read.item');
    const shared = !!host.collaboration.presence(shown.item);
    let made = '';
    const apply = (doc: unknown): boolean => {
      try {
        made = present(source, 'source').apply(doc, edit, shared);
        return true;
      } catch (error) {
        host.problems.failed(item, (error as Error).message);
        return false;
      }
    };
    const done = source?.text
      ? host.shell.editSeveral(() => {
          const was = host.hierarchy.doc<unknown>(item);
          const before = typeof was === 'string' ? was : (source.empty() as string);
          const box = { text: before };
          return apply(box) && box.text !== before ? [{ item, doc: box.text, from: before }] : undefined;
        }, 'Change')
      : host.shell.edit<unknown>(item, present(source, 'source').empty(), doc => void apply(doc));
    return done.then(() => {
      host.shell.redraw();
      return made;
    });
  };
  return {
    way: shown.way ?? '',
    can: key => !!of(`${key}.x`),
    draw: geometry => {
      const marked = /^[lf]\.(\d+)/.exec(shown.picked);
      const onto = [
        marked ? layers[Number(marked[1])] : undefined,
        ...layers.filter(read => !read.layer.filter?.trim()),
        ...layers,
      ].find(read => changeable(host, read));
      if (!onto) {
        host.shell.toast('Add a layer that shows GeoJSON data or NATO Vector Graphics data to draw on this map.');
        return;
      }
      void data(onto, { add: geometry }).then(made => {
        if (made) {
          shown.pick(`f.${onto.at}.${made}`);
        }
        /* what a filter keeps from the map is in the data all the same: a new user is told where it went */
        if (made && onto.layer.filter?.trim()) {
          host.shell.toast(
            `It was added to ${onto.item.name}; the filter of the layer ${onto.layer.name} may keep it off the map.`,
          );
        }
      });
    },
    reshape: (element, geometry) => {
      const found = of(element);
      if (found) {
        void data(found.read, { reshape: found.id, geometry });
      }
    },
    erase: element => {
      const found = of(element);
      if (!found) {
        return;
      }
      if (shown.picked === element) {
        shown.pick('');
      }
      void data(found.read, { delete: [found.id] });
    },
  };
};

/* keeps the base layer a map view chose, or forgets it, so that it shows what the Settings say */
const setBase = (doc: MapDocument, id: string | undefined): void => {
  if (id) {
    doc.base = id;
  } else {
    delete doc.base;
  }
};

/* What the Properties say of a map view beside what they say of every item: the base layer it is drawn over, its own
   choice kept in it, or what the Settings say. It is changed as the button beside the zoom changes it, one step of
   the map view's history, and not where the map view cannot be changed. */
export const properties = (item: Item, host: ToolHost): PropGroup | false => {
  const doc = host.hierarchy.doc<MapDocument>(item);
  if (!doc || typeof doc !== 'object' || !Array.isArray(doc.layers)) {
    return false;
  }
  const locked = !!host.hierarchy.lockedWhy(item) || !!host.hierarchy.unwritable(item);
  return [
    'Map',
    [
      [
        'Base layer',
        baseChoice(
          host,
          doc.base,
          id =>
            void host.shell
              .edit<MapDocument>(item, { layers: [] }, doc => {
                setBase(doc, id);
              })
              .then(() => {
                host.shell.redraw({ view: true, sheet: true });
              }),
          locked,
        ),
      ],
    ],
  ];
};

/* where a person left each map that showed, by the id of its item, for as long as the page is there */
const left = new Map<string, MapAt | null>();

/* The context menu of a feature (Link, with an item of another document: the feature is linked as an item of the data
   of its layer, ide-links) and of the map (Collaborate, where the page offers it); element is the feature's ('f.', the
   place of its layer and its id), or '' for the map. */
const menuOf =
  (host: ToolHost, item: Item, layers: readonly ReadLayer[]) =>
  (x: number, y: number, element: string): void => {
    const [, place, ...id] = element.startsWith('f.') ? element.split('.') : [];
    const read = place === undefined ? undefined : layers[Number(place)];
    const feature = read?.data?.features.find(one => one.id === id.join('.'));
    const link =
      read?.item && read.source && feature
        ? host.links.entry(
            read.item,
            linkOf(read.source, feature).key,
            host.hierarchy.lockedWhy(read.item) ?? host.hierarchy.unwritable(read.item),
          )
        : null;
    const entries = [link, host.collaboration.offer(item)].filter((one): one is MenuEntry => !!one);
    if (entries.length) {
      host.shell.menu(entries, x, y);
    }
  };

/* the whole zoom each map shows, by its item, as it last said it */
const zooms = new Map<string, number>();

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
              zooms.get(item.id),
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
            if (zooms.get(item.id) === step) {
              return;
            }
            zooms.set(item.id, step);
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
                id => void shown.change(doc => void setBase(doc, id)),
              ),
              x,
              y,
            );
          },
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
        const data = geoItems(host).find(item => !shows.includes(item.id));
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
        const mine = (doc: MapDocument): MapLayer => doc.layers[at];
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

/* the colours a layer can have; the layers of a map get them by turns */
export const COLOURS = LAYER_COLOURS;

/* how wide the box of the layers is on the map, with the room at its sides */
export const LAYERS_WIDE = 284;

/* layers is what the layers of the map hold and keep, where is where the map was left, null for a map that shows
   everything it has, and remember is told where it is taken; edit changes the features in the data of the layers, where
   it can */
export interface MapShown extends Shown<MapDocument> {
  layers: readonly ReadLayer[];
  where: MapAt | null;
  remember: (where: MapAt | null) => void;
  edit?: MapEdit;
  base: BaseLayer;
  /* what is wrong with the base layer the map view chose, which the Problems list */
  baseWrong?: string;
  chooseBase: (x: number, y: number) => void;
  /* what the map shows of the others while it is shared (spec 102), and its context menu */
  together?: MapTogether;
  menu?: (x: number, y: number, element: string) => void;
  /* told the zoom the map shows (MapPlane) */
  zoomed?: (zoom: number) => void;
}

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
  const of = layers[marked ? Number(marked[1]) : 0] ?? layers[0];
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
