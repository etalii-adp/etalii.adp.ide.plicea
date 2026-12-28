/* What the template rows.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { NvgFault } from '../format/read';
import { type NvgDocument, readNvg, allOf } from '../format/read-nvg';
import type { NvgElement } from '../format/read';
import type { Item, ToolHost } from '../../../../../core/client/portal/tool/kit';
import { symbolNameOf, drawSymbols } from './map/layers';
import { schemeOf } from '../../../../libraries/library-mil-sym/0.0.1/public';
import { useState, useEffect } from 'preact/hooks';

/* the last document of each item that could be read, by the item's id, and the text it was read from */
const readable = new Map<string, { text: string; document: NvgDocument }>();

/* the document of a text, read once for each text: where it breaks, the last one that could be read, with the fault */
export function documentOf(item: Item, text: string): { document: NvgDocument; stale?: NvgDocument['fault'] } {
  const kept = readable.get(item.id);
  if (kept?.text === text) {
    return { document: kept.document };
  }
  const document = readNvg(text);
  if (!document.fault) {
    readable.set(item.id, { text, document });
    return { document };
  }
  return kept ? { document: kept.document, stale: document.fault } : { document, stale: document.fault };
}

/* what a row of the table says of an element, in the words a search finds */
export const said = (element: NvgElement): string =>
  [
    element.type,
    element.key,
    element.label ?? '',
    element.symbol ? `${element.symbol.scheme}:${element.symbol.code}` : '',
    symbolNameOf(element) ?? '',
    element.content ?? '',
    ...Object.entries(element.modifiers).map(([name, value]) => `${name} ${value}`),
  ]
    .join(' ')
    .toLowerCase();

export const standardOf = (element: NvgElement): string =>
  element.symbol ? (schemeOf(element.symbol.scheme)?.label ?? element.symbol.scheme) : '';

/* what Elements is drawn with (useElements) */
export interface DrawnElements {
  search: string;
  find: Dispatch<StateUpdater<string>>;
  stale: NvgFault | undefined;
  all: NvgElement[];
  found: NvgElement[];
  host: ToolHost | undefined;
  item: Item;
  up: (() => void) | undefined;
  picked: string;
  pick: (element: string) => void;
  menu: (key: string, x: number, y: number) => boolean;
  add: (() => void) | undefined;
}

/* what Elements shows and what its events do, worked out before it is drawn */
export function useElements({
  host,
  item,
  text,
  up,
  picked,
  pick,
  menu,
  add,
}: {
  /* where the page gives none, no element shows whether it is linked */
  host?: ToolHost;
  item: Item;
  text: string;
  up: (() => void) | undefined;
  /* the element marked, and marking one: n. and its key, as the map names it */
  picked: string;
  pick: (element: string) => void;
  /* opens the context menu of an element at a point of the page; false where it has nothing to offer */
  menu: (key: string, x: number, y: number) => boolean;
  /* adds a point, as the button under the table does; none where the data cannot be changed */
  add?: (() => void) | undefined;
}): DrawnElements {
  const [search, find] = useState('');
  const { document, stale } = documentOf(item, text);
  /* what the symbols stand for comes once library-mil-sym is loaded, and the table is drawn again with it */
  const [, named] = useState(0);
  useEffect(() => {
    let gone = false;
    void drawSymbols(allOf(document.elements)).then(came => {
      if (came && !gone) {
        named(count => count + 1);
      }
    });
    return () => {
      gone = true;
    };
  }, [document]);
  const looked = search.trim().toLowerCase();
  const all = allOf(document.elements);
  const found = looked ? all.filter(element => said(element).includes(looked)) : all;
  return { search, find, stale, all, found, host, item, up, picked, pick, menu, add };
}
