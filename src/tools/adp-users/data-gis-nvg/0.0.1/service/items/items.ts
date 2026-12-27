/* The elements of NATO Vector Graphics data as Link lists them (src/core/platform/service/items.ts): each by its key, which is
   its uri, or @ and its place where it has none (format/read.ts), named by its label, under the labels of the groups
   that hold it. An element that was linked and updated elsewhere takes the new id as its uri and the new name as its
   label, each a splice of the file's text, so the rest of the file stays as it was. A text that is not well-formed XML
   lists nothing and takes no update. */
import type { ItemsForm, ItemUpdate, LinkableItem } from '../../../../../../core/platform/service/items';
import type { NvgText } from '../../document';
import { readNvg } from '../../format/read-nvg';
import type { NvgElement } from '../../format/read';
import { applied, attributeSet, elementOf } from '../../format/write';

/* what a person reads an element by: its label, the T modifier of its symbol, the text it holds, or its type */
const nameOf = (element: NvgElement): string =>
  element.label ?? element.modifiers.T ?? element.content?.trim() ?? element.type;

function listed(elements: readonly NvgElement[], path: readonly string[], into: LinkableItem[]): LinkableItem[] {
  for (const element of elements) {
    into.push({
      key: element.key,
      ...(element.uri ? { id: element.uri } : {}),
      name: nameOf(element),
      path,
      what: element.type,
    });
    if (element.children?.length) {
      listed(element.children, [...path, nameOf(element)], into);
    }
  }
  return into;
}

/* a text with one attribute of an element set, where the element is still there */
function setIn(text: string, key: string, name: string, value: string): string | undefined {
  const document = readNvg(text);
  if (document.fault || !elementOf(document, key)) {
    return undefined;
  }
  return applied(text, attributeSet(document, key, name, value));
}

export const items: ItemsForm<NvgText> = {
  read: text => text,
  write: text => text,
  items: text => {
    const document = readNvg(text);
    return document.fault ? [] : listed(document.elements, [], []);
  },
  update: (text: NvgText, update: ItemUpdate) => {
    let now: string | undefined = text;
    let key = update.key;
    if (update.newId !== undefined) {
      now = setIn(now, key, 'uri', update.newId);
      if (now === undefined) {
        return undefined;
      }
      key = update.newId;
    }
    if (update.name !== undefined) {
      now = setIn(now, key, 'label', update.name);
    }
    return now;
  },
  /* NVG takes any URI as an element's uri: a text without spaces */
  accepts: id => /^\S+$/.test(id),
};
