/* What the template rows.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import { type NvgDocument, readNvg, type NvgElement } from '../format/read';
import type { Item } from '../../../../core/client/common/tool/kit';
import { symbolNameOf } from './layers';
import { schemeOf } from '../../library-mil-sym/public';

/* the last document of each item that could be read, by the item's id, and the text it was read from */
const readable = new Map<string, { text: string; document: NvgDocument }>();

/* the document of a text, read once for each text: where it breaks, the last one that could be read, with the fault */
export function documentOf(item: Item, text: string): { document: NvgDocument; stale?: NvgDocument['fault'] } {
  const kept = readable.get(item.id);
  if (kept?.text === text) return { document: kept.document };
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
