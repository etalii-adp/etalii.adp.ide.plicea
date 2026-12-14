/* NATO Vector Graphics data as a page draws it (etalii.adp spec 117): its elements on a map (map.tsx) or as a table
   (rows.tsx), from the text of its file as it is now; the element marked is the same in both. The base layer of the map
   is the one its entry in the .adp says (the key base, which Properties change), else the one the Settings of maps say. */
import { h } from 'preact';
import { draw, type Item, type Tool, type ToolHost } from '../../../../core/client/common/tool/kit';
import { baseFor } from '../../data-gis-geojson/client/public';
import type { NvgText } from '../document';
import { NvgMap } from './map.tsx';
import { documentOf, Elements } from './rows.tsx';

/* the element marked in each item, by the item's id: a key, as the table and the map name it */
const marked = new Map<string, string>();

export const view: Tool = (area: HTMLElement, item: Item, host: ToolHost): void => {
  const text = host.hierarchy.doc<NvgText>(item);
  if (text === undefined) {
    host.shell.waiting(area, item);
    return;
  }
  const said = typeof text === 'string' ? text : '';
  const up = host.shell.higher(item);
  const picked = marked.get(item.id) ?? '';
  const pick = (key: string): void => {
    marked.set(item.id, key);
    view(area, item, host);
  };
  /* Link, with an item of another document (ide-links), for an element by its key */
  const menu = (key: string, x: number, y: number): boolean => {
    const link = key ? host.links.entry(item, key, host.hierarchy.lockedWhy(item) ?? null) : null;
    if (!link) return false;
    host.shell.menu([link], x, y);
    return true;
  };
  if (host.shell.shownAs(item) === 'table') {
    draw(area, h(Elements, { key: item.id, item, text: said, up, picked, pick, menu }));
    return;
  }
  const { document } = documentOf(item, said);
  draw(
    area,
    h(NvgMap, {
      key: item.id,
      document,
      colour: host.hierarchy.kind(item.kind).colour,
      base: baseFor(host, item.entryKeys?.base),
      /* the map names an element by its layer and key */
      picked: picked ? `n.${picked}` : '',
      pick: element => pick(element.replace(/^n\./, '').replace(/#\d+$/, '')),
      menu: (x: number, y: number) => void menu(picked, x, y),
      up,
    }),
  );
};
