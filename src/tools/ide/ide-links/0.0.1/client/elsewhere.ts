/* Where an item that is linked lives besides its own document: the other documents that hold its id, as the entry Link
   of its context menu lists them under it (dialog.ts, linkedMenu). Nothing here reaches the page. */
import type { LinkableDocument, LinkableItem } from '../../../../../core/client/common/tool/kit';

/* how many documents the submenu of Link names; where more hold the item, it offers a popup with a filter instead */
export const LISTED = 7;
/* between the names of the levels above a document */
export const SEP = ' › ';
/* the event the page sends on its document once a link was made or taken away, so that what shows which elements are
   linked (label.tsx) reads them again */
export const LINKS_CHANGED = 'adp-links-changed';

/** The item of a document by its key there, and the other documents that hold its id, in the order the project lists
    them; none where the item has no id or is held by no other document. */
export function elsewhere(
  documents: readonly LinkableDocument[],
  itemId: string,
  key: string,
): { item: LinkableItem | undefined; documents: LinkableDocument[] } {
  const item = documents.find(document => document.itemId === itemId)?.items.find(one => one.key === key);
  const id = item?.id;
  if (!id) {
    return { item, documents: [] };
  }
  return {
    item,
    documents: documents.filter(
      document => document.itemId !== itemId && document.items.some(other => other.id === id),
    ),
  };
}

/* the documents that hold an id; only its own where an item has none */
const holdersOf = (documents: readonly LinkableDocument[], itemId: string, item: LinkableItem): Set<string> =>
  item.id
    ? new Set(documents.filter(document => document.items.some(one => one.id === item.id)).map(one => one.itemId))
    : new Set([itemId]);

/** Why an item of another document cannot be linked with the item Link was opened on, or nothing where it can. An item
    is never linked with another item of its own document, and is linked with at most one item of each document: an
    item whose document holds one linked with it already cannot be, nor one whose own links reach a document that one
    of its links is in. A document is an item of its own too (its key @, its id its own), and two documents are never
    linked. */
export function whyNotWith(
  documents: readonly LinkableDocument[],
  source: { itemId: string; item: LinkableItem },
  other: { itemId: string; item: LinkableItem },
): string | undefined {
  if (other.itemId === source.itemId) {
    return 'It is in the same document.';
  }
  if (source.item.id && other.item.id === source.item.id) {
    return 'Linked with it already';
  }
  /* a document keeps its own id, so two of them, or what each is linked with, never share one */
  const isDocument = (id: string | undefined): boolean => !!id && documents.some(document => document.itemId === id);
  if (isDocument(source.item.id) && isDocument(other.item.id)) {
    return 'Two documents cannot be linked with each other.';
  }
  const mine = holdersOf(documents, source.itemId, source.item);
  if (mine.has(other.itemId)) {
    return 'Its document holds an item linked with it already.';
  }
  const theirs = holdersOf(documents, other.itemId, other.item);
  const both = documents.find(document => mine.has(document.itemId) && theirs.has(document.itemId));
  return both ? `Its links reach ${both.name}, where it has a link already.` : undefined;
}

/** Where a document is, as the levels above it name it: empty for one at the top. */
export const pathOf = (document: LinkableDocument): string => document.path.join(SEP);
