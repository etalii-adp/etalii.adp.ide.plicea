/* The documents of the project whose items a relation of a table can name (ide-links, HostLinks.documents), as a
   table reads them while it shows: read again whenever the table changes, so that what a relation names is called as
   it is now. Nothing is read for a table that has no relation that can name items of a document. */
import { useEffect, useState } from 'preact/hooks';
import { LINKED_ROWS, PROJECT, type KnowledgeTableDocument } from '../document';
import { sameId } from '../../../../../core/platform/ids';
import type {
  DeepReadonly,
  LinkableDocument,
  LinkableItem,
  ToolHost,
} from '../../../../../core/client/portal/tool/kit';
import { ignored } from '../../../../../core/log';
import type { Named } from '../format/query/values';

type Doc = DeepReadonly<KnowledgeTableDocument>;
export type Linked = readonly LinkableDocument[];

/* whether a table has a relation that names the items of a document that is no knowledge table, or a rollup that
   fetches from the rows a row is linked with: the rows of a knowledge table are read from it, and need no reading of
   every document after each change */
const asks = (host: ToolHost, doc: Doc): boolean => {
  const tables = new Set(host.hierarchy.ofTool('knowledge-designer').map(one => one.id));
  return doc.properties.some(
    property =>
      (property.type === 'relation' &&
        !!property.target &&
        property.target !== PROJECT &&
        !tables.has(property.target)) ||
      (property.type === 'rollup' && property.via === LINKED_ROWS),
  );
};

/* the documents as they were read last, for what shows a table outside its page, as the Properties of a row */
let last: Linked = [];
export const lastLinked = (): Linked => last;

/** The documents a table's links name items of, once they are read; none until then. */
export function useLinked(host: ToolHost, doc: Doc): Linked {
  const [linked, setLinked] = useState<Linked>(last);
  const wanted = asks(host, doc);
  useEffect(() => {
    if (!wanted) {
      return;
    }
    let gone = false;
    host.links
      .documents()
      .then(documents => {
        last = documents;
        if (!gone) {
          setLinked(documents);
        }
      })
      .catch(ignored('knowledge-designer/linked'));
    return () => {
      gone = true;
    };
  }, [doc, wanted]);
  return linked;
}

/** The items of the document of an item, as a relation names them; none where it holds none or is not read yet. */
export const itemsOf = (linked: Linked, target: string | undefined): readonly LinkableItem[] =>
  linked.find(one => one.itemId === target)?.items ?? [];

/** An item of a document by its id, or by the key Link knew it by where it had no id when it was named. */
export const itemNamed = (linked: Linked, target: string | undefined, id: string): LinkableItem | undefined => {
  const items = itemsOf(linked, target);
  return items.find(one => one.key !== '@' && !!one.id && sameId(one.id, id)) ?? items.find(one => one.key === id);
};
/** What a table names outside itself, with what a relation names in a document called by its name there. */
export const withElements = (names: Named, linked: Linked): Named => ({
  ...names,
  element: (property, id) => itemNamed(linked, property.target, id)?.name,
});
