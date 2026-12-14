/* Where an item that is linked lives besides its own document: the other documents that hold its id, as the entry Link
   of its context menu lists them under it (dialog.ts, linkedMenu). Nothing here reaches the page. */
import type { LinkableDocument, LinkableItem } from '../../../../core/client/common/tool/kit';

/* how many documents the submenu of Link names; where more hold the item, it offers a popup with a filter instead */
export const LISTED = 7;
/* between the names of the levels above a document */
export const SEP = ' › ';

/** The item of a document by its key there, and the other documents that hold its id, in the order the project lists
    them; none where the item has no id or is held by no other document. */
export function elsewhere(
  documents: readonly LinkableDocument[],
  itemId: string,
  key: string,
): { item: LinkableItem | undefined; documents: LinkableDocument[] } {
  const item = documents.find(document => document.itemId === itemId)?.items.find(one => one.key === key);
  const id = item?.id;
  if (!id) return { item, documents: [] };
  return {
    item,
    documents: documents.filter(
      document => document.itemId !== itemId && document.items.some(other => other.id === id),
    ),
  };
}

/** Where a document is, as the levels above it name it: empty for one at the top. */
export const pathOf = (document: LinkableDocument): string => document.path.join(SEP);
