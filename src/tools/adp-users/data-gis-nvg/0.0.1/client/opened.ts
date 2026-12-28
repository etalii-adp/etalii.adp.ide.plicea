/* Designer: NATO Vector Graphics data (etalii.adp spec 117). Its elements show on a map (map.tsx) or as a table
   (rows.tsx), from the text of its file as it is now, and are changed there as that text (format/edit.ts): the Toolbox
   draws points, lines and areas on the map and adds a point with a common symbol, the button under the table adds a
   point, and the Properties change and remove the element that is marked (sheet.ts). The base layer of the map is the
   one its entry in the .adp says (the key base, which the Properties change), else the one the Settings of maps say. */
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { NvgDocument } from '../format/read-nvg';
import { type BaseLayer, boxOf, POINT, LINE, AREA, isDrawing } from '../../../../libraries/library-geo/0.0.1/public';
import { h, type VNode } from 'preact';
import {
  toolBy,
  type Item,
  type MenuEntry,
  type Shown,
  type Tool,
  type ToolHost,
  SELECT,
} from '../../../../../core/client/portal/tool/kit';
import { baseFor, basesMenu } from '../../../data-gis-geojson/0.0.1/client/public';
import { chooseBase } from './map/base';
import {
  DRAW_WAYS,
  mapShown,
  mapUnder,
  type MapTogether,
  type MapEdit,
} from '../../../../libraries/library-geo/0.0.1/client/public';
import { pointXml, withRemoved, type Place } from '../format/edit';
import { allOf, readNvg } from '../format/read-nvg';
import { newExampleFile } from '../disk/starter';
import { ELEMENT, keyOf, type NvgBox } from './shared';
import { toolboxGroups } from './toolbox.tsx';
import { entryXml, GRAPHIC_PIXELS, entryShape, measuredXml, sizeShown } from './toolbox';
import { symbolSetOf, drawingHintsOf, symbolSizeOf } from './tool-settings';
import { added, placesOf, drawnXml, rewrite, reshaped } from './operations';
import { featuresOf } from './map/geo';
import { documentOf } from './rows';
import { elementSheet } from './properties';
import { useState, useEffect, useRef } from 'preact/hooks';
import { anchorGuide, graphicFigure, scaleAt } from '../../../../libraries/library-mil-sym/0.0.1/client/public';
import { LABELS_LOOK } from './map/map';
import { sizeSymbols, labelSymbols } from './map/layers';
import { nonEmpty } from '../../../../../core/platform/present';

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

/* the context menu of an element (Link, with an item of another document) and of the map (Collaborate) */
function menuOf(host: ToolHost, item: Item): (element: string, x: number, y: number) => boolean {
  return (element, x, y) => {
    const link = element ? host.links.entry(item, keyOf(element), host.hierarchy.lockedWhy(item) ?? null) : null;
    const offer: MenuEntry | null = host.collaboration.offer(item);
    const entries = [link, offer].filter((one): one is MenuEntry => !!one);
    if (!entries.length) {
      return false;
    }
    host.shell.menu(entries, x, y);
    return true;
  };
}

/* the middle of what the data has, where a point is added that is not dropped somewhere: longitude and latitude 0 for
   data that has nothing */
function middleOf(item: Item, text: string): Place {
  const box = boxOf(featuresOf(documentOf(item, text).document.elements));
  return box ? [(box.west + box.east) / 2, (box.south + box.north) / 2] : [0, 0];
}

/* the size a tactical graphic is added at: a fifth of what the data spans, and a hundredth of a degree for data that
   has one place or none */
function spanOf(item: Item, text: string): number {
  const box = boxOf(featuresOf(documentOf(item, text).document.elements));
  const span = box ? Math.max(box.east - box.west, box.north - box.south) / 5 : 0;
  return span > 0 ? span : 0.01;
}

/* how wide a tactical graphic is added on the map, in its pixels */

/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
export const viewWith = ({
  NvgData,
}: {
  NvgData: (
    props: Shown<NvgBox> & {
      colour: string;
      base: BaseLayer;
      chooseBase: (x: number, y: number) => void;
      together?: MapTogether;
      /* opens the context menu of an element (n. and its key, or '' for the map) at a point of the page; false where it has
     nothing to offer */
      menu: (element: string, x: number, y: number) => boolean;
      add: () => void;
      showMap: () => void;
    },
  ) => VNode;
}): Tool =>
  toolBy(host =>
    host.shell.editor<NvgBox>({
      text: true,
      View: (shown: Shown<NvgBox>): VNode =>
        h(NvgData, {
          ...shown,
          colour: host.hierarchy.kind(shown.item.kind).colour,
          base: baseFor(host, shown.item.entryKeys?.base),
          /* the menu beside the zoom chooses the base layer as GeoJSON data's does, kept in the entry */
          chooseBase: (x: number, y: number) => {
            const chose = nonEmpty(shown.item.entryKeys?.base);
            host.shell.menu(
              basesMenu(host, baseFor(host, chose), chose, id => {
                chooseBase(host, shown.item, id);
              }),
              x,
              y,
            );
          },
          together: togetherOf(host, shown.item),
          menu: menuOf(host, shown.item),
          showMap: () => {
            host.shell.openDoc(shown.item, 'map');
          },
          add: () => {
            let made = '';
            void shown.change(
              box => void (made = added(host, shown.item, box, pointXml(middleOf(shown.item, box.text)))),
              () => made,
            );
          },
        }) as VNode,
      empty: () => ({ text: newExampleFile() }),
      onto: 'the overlay',
      /* the Toolbox draws elements on the map, and moves, reshapes and erases what is there (library-geo's ways) */
      ways: DRAW_WAYS,
      /* and adds a point, a unit or any symbol or tactical graphic of the document's symbol set, in the middle of
       what is there (toolbox.ts); the field above them finds one by what it stands for */
      offers: item =>
        toolboxGroups(symbolSetOf(host, item), () => {
          host.shell.redraw();
        }),
      search: 'Search symbols and tactical graphics',
      /* what is dropped on the map goes where it was let go; what is added otherwise, in the middle of the map where it
       shows, else of the data; a tactical graphic some 160 pixels of the map wide, so that it fits what is shown */
      add: (box, { entry, item, dropped }) => {
        const on = (dropped && mapUnder(dropped.x, dropped.y)) ?? mapShown();
        const xml = entryXml(
          entry,
          symbolSetOf(host, item),
          on?.place ?? middleOf(item, box.text),
          on ? on.perPixel * GRAPHIC_PIXELS : spanOf(item, box.text),
        );
        return xml ? added(host, item, box, xml) : '';
      },
      /* several can be selected: every element by Select All, and Delete takes what is selected away */
      selection: {
        all: box => allOf(readNvg(box.text).elements).map(one => `${ELEMENT}${one.key}`),
        remove: (box, elements) => {
          const keys = [...new Set(elements.filter(one => one.startsWith(ELEMENT)).map(keyOf))];
          box.text = withRemoved(box.text, keys);
        },
      },
      sheet: (box, element, sheets) => elementSheet(box, element, sheets),
    }),
  );

export const WAY_OF = { point: POINT, line: LINE, area: AREA } as const;

/* how long a click waits to be the first of a double click */
export const DOUBLE_CLICK = 400;

/* what NvgData is drawn with (useNvgData) */
export type DrawnNvgData =
  | {
      stop: 0;
    }
  | {
      stop: 1;
      host: ToolHost;
      item: Item;
      doc: { readonly text: string };
      picked: string;
      pick: (element: string) => void;
      locked: boolean;
      up: (() => void) | undefined;
      menu: (element: string, x: number, y: number) => boolean;
      add: () => void;
    }
  | {
      stop: 2;
      host: ToolHost;
      picked: string;
      pick: (element: string) => void;
      choose: ((way: string) => void) | undefined;
      up: (() => void) | undefined;
      colour: string;
      base: BaseLayer;
      chooseBase: (x: number, y: number) => void;
      together: MapTogether | undefined;
      menu: (element: string, x: number, y: number) => boolean;
      labels: boolean;
      shownLabels: Dispatch<StateUpdater<boolean>>;
      document: NvgDocument;
      edit: MapEdit | undefined;
      size: number;
    };

/* what NvgData shows and what its events do, worked out before it is drawn; ${tag} says which of its returns it reached */
export function useNvgData({
  host,
  item,
  doc,
  shows,
  picked,
  pick,
  locked,
  change,
  way,
  choose,
  up,
  colour,
  base,
  chooseBase,
  together,
  menu,
  add,
  showMap,
}: Shown<NvgBox> & {
  colour: string;
  base: BaseLayer;
  chooseBase: (x: number, y: number) => void;
  together?: MapTogether;
  /* opens the context menu of an element (n. and its key, or '' for the map) at a point of the page; false where it has
     nothing to offer */
  menu: (element: string, x: number, y: number) => boolean;
  add: () => void;
  showMap: () => void;
}): DrawnNvgData {
  const mode = shows === 'map' ? 'map' : 'table';
  /* an entry of the Toolbox that was clicked is placed on the map with a click, or drawn place by place, a right click
     ending it (ToolboxEntry.draws); then Select is chosen again, as it is with Escape */
  const armed = way && !isDrawing(way) && way !== SELECT ? entryShape(way, symbolSetOf(host, item)) : undefined;
  /* what the standard says of the places of the graphic armed, in the order they are clicked, as mil-sym-ts documents
     it (Peter, 2026-12-15: placing the main attack was "tediously difficult") */
  const [guide, guided] = useState<{ symbol: string; text: string } | null>(null);
  const symbol = armed && armed.geometry !== 'point' && !armed.measured ? armed.symbol : undefined;
  /* the hint is said only where the settings of the tool ask for it (Drawing hints) */
  const hints = drawingHintsOf(host);
  useEffect(() => {
    if (!symbol || !hints || guide?.symbol === symbol) {
      return;
    }
    let current = true;
    const colon = symbol.indexOf(':');
    void anchorGuide(symbol.slice(0, colon), symbol.slice(colon + 1)).then(text => {
      if (current) {
        guided(text ? { symbol, text } : null);
      }
    });
    return () => void (current = false);
  }, [symbol, hints]);
  const chosen = useRef(way);
  useEffect(() => {
    const switches = chosen.current !== way && (isDrawing(way) || armed) && mode === 'table' && !locked;
    chosen.current = way;
    if (!switches) {
      return;
    }
    /* an entry that was clicked shows the map only once it is not a double click, which adds it at once (and ends
       its choice) */
    const later = setTimeout(showMap, armed ? DOUBLE_CLICK : 0);
    return () => {
      clearTimeout(later);
    };
  }, [way]);
  useEffect(() => {
    if (!armed) {
      return;
    }
    const key = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        choose?.(SELECT);
      }
    };
    addEventListener('keydown', key);
    return () => {
      removeEventListener('keydown', key);
    };
  }, [!!armed]);
  /* whether the map says the labels of its elements, as this browser keeps it (the button beside the search) */
  const [labels, shownLabels] = useState(() => host.shell.looked(LABELS_LOOK) !== false);
  if (!doc) {
    return { stop: 0 as const };
  }
  if (mode === 'table') {
    return { stop: 1 as const, host, item, doc, picked, pick, locked, up, menu, add };
  }
  const { document, stale } = documentOf(item, doc.text);
  const edit: MapEdit | undefined =
    locked || stale
      ? undefined
      : {
          way: armed ? WAY_OF[armed.geometry] : (way ?? ''),
          least: armed?.least,
          most: armed?.most,
          guide: hints && symbol && guide?.symbol === symbol ? guide.text : undefined,
          /* the graphic is seen taking shape while its places are clicked, drawn as it will be */
          preview: symbol
            ? (places, zoom) => {
                const colon = symbol.indexOf(':');
                const ys = places.map(place => place[1]);
                return graphicFigure(
                  symbol.slice(0, colon),
                  symbol.slice(colon + 1),
                  places,
                  {},
                  scaleAt(Math.max(0, Math.round(zoom)), (Math.min(...ys) + Math.max(...ys)) / 2),
                );
              }
            : undefined,
          can: () => true,
          draw: geometry => {
            let made = '';
            const said = armed ? { symbol: armed.symbol, label: armed.label } : {};
            /* a graphic drawn by measures gets them in metres, of a size that fits the map as it shows */
            const measured = armed && measuredXml(armed, placesOf(geometry), sizeShown());
            void change(
              box => void (made = added(host, item, box, nonEmpty(measured) ?? drawnXml(geometry, said))),
              () => made,
            );
            if (armed) {
              choose?.(SELECT);
            }
          },
          reshape: (element, geometry) => void rewrite(host, item, change, text => reshaped(text, element, geometry)),
          erase: element =>
            void rewrite(
              host,
              item,
              change,
              text => withRemoved(text, [keyOf(element)]),
              picked === element ? '' : undefined,
            ),
        };
  /* the symbols are drawn as large as the settings of the tool say (Symbol size) */
  const size = symbolSizeOf(host);
  sizeSymbols(size);
  labelSymbols(labels);
  return {
    stop: 2 as const,
    host,
    picked,
    pick,
    choose,
    up,
    colour,
    base,
    chooseBase,
    together,
    menu,
    labels,
    shownLabels,
    document,
    edit,
    size,
  };
}
