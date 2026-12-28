/* What is chosen on the map view, its menu and its edits. */
import type { Item, MenuEntry, PropGroup, Shown, ToolHost } from '../../../../../core/client/portal/tool/kit';
import type { MapAt, MapEdit, MapTogether } from '../../../../libraries/library-geo/0.0.1/client/public';
import type { ReadLayer } from './layers';
import { LAYER_COLOURS, type MapDocument } from '../document';
import { type BaseLayer, type GeoEdit, linkOf } from '../../../../libraries/library-geo/0.0.1/public';
import { present } from '../../../../../core/platform/present';
import { baseChoice } from '../../../data-gis-geojson/0.0.1/client/public';

export const togetherOf = (host: ToolHost, item: Item): MapTogether => ({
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

export const editOf = (
  host: ToolHost,
  shown: Shown<MapDocument>,
  layers: readonly ReadLayer[],
): MapEdit | undefined => {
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
export const setBase = (doc: MapDocument, id: string | undefined): void => {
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
/* whether the map of an item was moved before */
export const isLeft = (key: string): boolean => left.has(key);
/* where the map of an item was left */
export const leftAt = (key: string): MapAt | null | undefined => left.get(key);
/* keeps where the map of an item was left */
export const leavesAt = (key: string, value: MapAt | null): void => void left.set(key, value);

/* The context menu of a feature (Link, with an item of another document: the feature is linked as an item of the data
   of its layer, ide-links) and of the map (Collaborate, where the page offers it); element is the feature's ('f.', the
   place of its layer and its id), or '' for the map. */
export const menuOf =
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
/* the step of zoom of the map of an item */
export const zoomStepOf = (key: string): number | undefined => zooms.get(key);
/* keeps the step of zoom of the map of an item */
export const zoomStepIs = (key: string, value: number): void => void zooms.set(key, value);

/* the colours a layer can have; the layers of a map get them by turns */
export const COLOURS = LAYER_COLOURS;

/* layers is what the layers of the map hold and keep, where is where the map was left, null for a map that shows
   everything it has, and remember is told where it is taken; edit changes the features in the data of the layers, where
   it can */
export interface MapShown extends Shown<MapDocument> {
  layers: readonly ReadLayer[];
  where: MapAt | null;
  remember: (where: MapAt | null) => void;
  edit?: MapEdit | undefined;
  base: BaseLayer;
  /* what is wrong with the base layer the map view chose, which the Problems list */
  baseWrong?: string | undefined;
  chooseBase: (x: number, y: number) => void;
  /* what the map shows of the others while it is shared (spec 102), and its context menu */
  together?: MapTogether;
  menu?: (x: number, y: number, element: string) => void;
  /* told the zoom the map shows (MapPlane) */
  zoomed?: (zoom: number) => void;
}
