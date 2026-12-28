/* The items the Link dialog finds by a name, in groups. */
import type { LinkableDocument, LinkableItem, PageReach } from '../../../../../core/client/portal/tool/kit';
import { LINKS_CHANGED, SEP } from './elsewhere';
import type { LinkGroup, LinkRow } from './dialog-shared';
import { nth, present } from '../../../../../core/platform/present';

/* an item of a document, as the dialog knows it */
interface Found {
  readonly document: LinkableDocument;
  readonly item: LinkableItem;
}
export interface Shown {
  /* linking an item, finding duplicates, opening one of the documents a linked item is in, or unlinking it from some */
  readonly mode: 'link' | 'duplicates' | 'open' | 'unlink';
  /* the item Link was opened on */
  readonly source?: { itemId: string; key: string };
  documents?: readonly LinkableDocument[];
  filtered: string;
  /* the items chosen, by their ids in the list, in the order they were chosen */
  chosen: string[];
  name: string;
  element?: HTMLElement;
  /* what Open and Unlink say of the item whose documents they list, and its id, which the document Open opens shows */
  about?: string;
  shows?: string | undefined;
}

export const rowId = (document: LinkableDocument, item: LinkableItem): string => `${document.itemId}\n${item.key}`;
/* a name as names are compared to find duplicates: what case and spaces make no difference of */
const comparable = (name: string): string => name.trim().replace(/\s+/g, ' ').toLowerCase();
/* the item a row stands for */
const found = (shown: Shown, id: string): Found | undefined => {
  const [itemId, key] = id.split('\n');
  const document = shown.documents?.find(one => one.itemId === itemId);
  const item = document?.items.find(one => one.key === key);
  return document && item ? { document, item } : undefined;
};
export const sourceOf = (shown: Shown): Found | undefined =>
  shown.source ? found(shown, `${shown.source.itemId}\n${shown.source.key}`) : undefined;
/* what is said under an item: where it is in its document, and what it is */
export const inDocument = (item: LinkableItem): string => [...(item.what ? [item.what] : []), ...item.path].join(SEP);
/* where a document is, as the levels above it name it */
const placeOf = (document: LinkableDocument): string => [...document.path, document.name].join(SEP);
/* whether what is typed is in what an item is called and where it is */
export const matches = (shown: Shown, document: LinkableDocument, item: LinkableItem): boolean => {
  const words = shown.filtered.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) {
    return true;
  }
  const said = [item.name, item.what ?? '', ...item.path, document.name, ...document.path].join(' ').toLowerCase();
  return words.every(word => said.includes(word));
};
/* the groups of Find Potential Duplicates: the items that are not linked, by their names, where two documents or more
   hold a name */
export function nameGroups(shown: Shown): LinkGroup[] {
  const byName = new Map<string, Found[]>();
  for (const document of shown.documents ?? []) {
    for (const item of document.items) {
      if (item.uses <= 1 && item.name.trim()) {
        const name = comparable(item.name);
        byName.set(name, [...(byName.get(name) ?? []), { document, item }]);
      }
    }
  }
  return [...byName.entries()]
    .filter(([, all]) => new Set(all.map(one => one.document.itemId)).size > 1)
    .sort(([one], [other]) => one.localeCompare(other))
    .flatMap(([name, all]) => {
      const rows: LinkRow[] = all
        .filter(one => matches(shown, one.document, one.item))
        .map(({ document, item }) => ({
          id: rowId(document, item),
          name: item.name,
          under: [placeOf(document), ...(inDocument(item) ? [inDocument(item)] : [])].join(SEP),
          linked: false,
          chosen: shown.chosen.includes(rowId(document, item)),
        }));
      return rows.length ? [{ id: name, title: nth(all, 0).item.name, beside: `${all.length} items`, rows }] : [];
    });
}

/* the items that would be linked, the source first where there is one */
export const linkedOf = (shown: Shown): Found[] => [
  ...(shown.mode === 'link' ? (sourceOf(shown) ? [present(sourceOf(shown), 'sourceOf(shown)')] : []) : []),
  ...shown.chosen.flatMap(id => found(shown, id) ?? []),
];
/* the names the linked item can take: those of the items, each once */
export const namesOf = (shown: Shown): string[] => [...new Set(linkedOf(shown).map(one => one.item.name))];
/* why what is chosen cannot be linked now; nothing where it can */
export function whyNot(shown: Shown): string {
  if (!shown.documents || shown.mode === 'open') {
    return '';
  }
  if (shown.mode === 'unlink') {
    return shown.chosen.length ? '' : 'Tick the documents to unlink it from.';
  }
  if (shown.mode === 'link' && !sourceOf(shown)) {
    return 'The item is not in what the project holds now. Save its document and open Link again.';
  }
  const all = linkedOf(shown);
  const documents = all.map(one => one.document.itemId);
  const twice = all.find((one, at) => documents.indexOf(one.document.itemId) !== at);
  if (twice) {
    return `Two items of ${twice.document.name} cannot be linked: they are in one document.`;
  }
  if (all.filter(one => one.item.key === '@').length > 1) {
    return 'Two documents cannot be linked with each other.';
  }
  return '';
}
export const ready = (shown: Shown): boolean =>
  shown.mode === 'open'
    ? shown.chosen.length === 1
    : shown.mode === 'unlink'
      ? shown.chosen.length > 0
      : !!shown.documents && linkedOf(shown).length > 1 && !whyNot(shown);
/* whether the dialog lists documents rather than items */
export const listsDocuments = (shown: Shown): boolean => shown.mode === 'open' || shown.mode === 'unlink';

export const PRESSED = { link: 'Link', duplicates: 'Link', open: 'Open', unlink: 'Unlink' } as const;

/* The items of the project as Link reads them, kept a moment so that the menus of several elements opened one after
   the other read them once; a link forgets them. */
const KEPT_MS = 3000;
let kept: { at: number; documents: Promise<readonly LinkableDocument[]> } | undefined;
export const forget = (): void => void (kept = undefined);
/* once a link was made or taken away: what was read is forgotten, and what shows which elements are linked is told */
export const changed = (): void => {
  forget();
  document.dispatchEvent(new CustomEvent(LINKS_CHANGED));
};
/* What a document offers to link to. */
export function linkables(page: PageReach): Promise<readonly LinkableDocument[]> {
  if (!kept || Date.now() - kept.at > KEPT_MS) {
    const documents = page.project().content.linkables();
    kept = { at: Date.now(), documents };
    documents.catch(forget);
  }
  return kept.documents;
}

/* how long a document that is opened may take to show the item it was opened for */
export const SHOWS_WITHIN_MS = 4000;
