/* Designer: NATO Vector Graphics data (etalii.adp spec 117). Its elements show on a map (map.tsx) or as a table
   (rows.tsx), from the text of its file as it is now, and are changed there as that text (format/edit.ts): the Toolbox
   draws points, lines and areas on the map and adds a point with a common symbol, the button under the table adds a
   point, and the Properties change and remove the element that is marked (sheet.ts). The base layer of the map is the
   one its entry in the .adp says (the key base, which the Properties change), else the one the Settings of maps say. */
import { h, type VNode } from 'preact';
import {
  toolBy,
  type Item,
  type MenuEntry,
  type Shown,
  type Tool,
  type ToolHost,
} from '../../../../core/client/common/tool/kit';
import { baseFor, basesMenu } from '../../data-gis-geojson/client/public';
import { chooseBase } from './base';
import { DRAW_WAYS, type MapTogether } from '../../library-geo/client/public';
import { boxOf } from '../../library-geo/public';
import { pointXml, withRemoved, type Place } from '../format/edit';
import { allOf, readNvg } from '../format/read';
import { starter } from '../disk/starter';
import { COMMON_SYMBOLS, commonCode, ELEMENT, keyOf, type NvgBox } from './shared';
import { symbolSetOf } from './tool-settings';
import { added } from './operations';
import { NvgData } from './view.tsx';
import { featuresOf } from './geo';
import { documentOf } from './rows';
import { elementSheet } from './properties';

const togetherOf = (host: ToolHost, item: Item): MapTogether => ({
  presence: () => host.collaboration.presence(item),
  watch: changed => host.collaboration.watch(item, changed),
  report: what => host.collaboration.report(item, what),
  follow: id => host.collaboration.follow(item, id),
});
/* the context menu of an element (Link, with an item of another document) and of the map (Collaborate) */
function menuOf(host: ToolHost, item: Item): (element: string, x: number, y: number) => boolean {
  return (element, x, y) => {
    const link = element ? host.links.entry(item, keyOf(element), host.hierarchy.lockedWhy(item) ?? null) : null;
    const offer: MenuEntry | null = host.collaboration.offer(item);
    const entries = [link, offer].filter((one): one is MenuEntry => !!one);
    if (!entries.length) return false;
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

export const view: Tool = toolBy(host =>
  host.shell.editor<NvgBox>({
    text: true,
    View: (shown: Shown<NvgBox>): VNode =>
      h(NvgData, {
        ...shown,
        colour: host.hierarchy.kind(shown.item.kind).colour,
        base: baseFor(host, shown.item.entryKeys?.base),
        /* the menu beside the zoom chooses the base layer as GeoJSON data's does, kept in the entry */
        chooseBase: (x: number, y: number) => {
          const chose = shown.item.entryKeys?.base || undefined;
          host.shell.menu(
            basesMenu(host, baseFor(host, chose), chose, id => chooseBase(host, shown.item, id)),
            x,
            y,
          );
        },
        together: togetherOf(host, shown.item),
        menu: menuOf(host, shown.item),
        showMap: () => host.shell.openDoc(shown.item, 'map'),
        add: () => {
          let made = '';
          void shown.change(
            box => void (made = added(host, shown.item, box, pointXml(middleOf(shown.item, box.text)))),
            () => made,
          );
        },
      }) as VNode,
    empty: () => ({ text: starter() }),
    onto: 'the overlay',
    /* the Toolbox draws elements on the map, and moves, reshapes and erases what is there (library-geo's ways) */
    ways: DRAW_WAYS,
    /* and adds a point with one of the common symbols, in the middle of what is there */
    offers: [
      {
        title: 'Symbols',
        entries: [
          { id: 'point', label: 'Point', icon: 'target', colour: 'olive' },
          ...COMMON_SYMBOLS.map(one => ({ id: one.id, label: one.label, icon: 'flag', colour: one.colour })),
        ],
      },
    ],
    add: (box, { entry, item }) => {
      /* a symbol of the Toolbox is written in the symbol set the settings say; a plain point has none */
      const common = COMMON_SYMBOLS.find(one => one.id === entry);
      const symbol = common ? commonCode(common, symbolSetOf(host)) : undefined;
      const label = common?.label;
      return added(host, item, box, pointXml(middleOf(item, box.text), { symbol, label }));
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
