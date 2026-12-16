/* The documents of the project whose items a link of a table can name (ide-links, HostLinks.documents), as a table
   reads them while it shows: read again whenever the table changes, so that what a link names is called as it is now.
   Nothing is read for a table that has no link that names items of a document. */
import { useEffect, useState } from 'preact/hooks';
import { LINKED_ROWS, type KnowledgeTableDocument } from '../document';
import type { DeepReadonly, LinkableDocument, LinkableItem, ToolHost } from '../../../../core/client/common/tool/kit';
import type { Named } from './query';

type Doc = DeepReadonly<KnowledgeTableDocument>;
export type Linked = readonly LinkableDocument[];

/* whether a table has a link that names items of a document, or a rollup that fetches through a link or from the
   rows a row is linked with */
const asks = (doc: Doc): boolean =>
  doc.properties.some(
    property =>
      (property.type === 'link' && !!property.target) ||
      (property.type === 'rollup' &&
        (property.via === LINKED_ROWS || doc.properties.some(one => one.id === property.via && one.type === 'link'))),
  );

/* the documents as they were read last, for what shows a table outside its page, as the Properties of a row */
let last: Linked = [];
export const lastLinked = (): Linked => last;

/** The documents a table's links name items of, once they are read; none until then. */
export function useLinked(host: ToolHost, doc: Doc): Linked {
  const [linked, setLinked] = useState<Linked>(last);
  const wanted = asks(doc);
  useEffect(() => {
    if (!wanted) return;
    let gone = false;
    host.links
      .documents()
      .then(documents => {
        last = documents;
        if (!gone) setLinked(documents);
      })
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [doc, wanted]);
  return linked;
}

/** The items of the document of an item, as a link names them; none where it holds none or is not read yet. */
export const itemsOf = (linked: Linked, target: string | undefined): readonly LinkableItem[] =>
  linked.find(one => one.itemId === target)?.items ?? [];

/** What a table names outside itself, with what a link names in a document called by its name there. */
export const withElements = (names: Named, linked: Linked): Named => ({
  ...names,
  element: (property, key) => itemsOf(linked, property.target).find(one => one.key === key)?.name,
});
