/* What the page knows of the other tables a relation leads to, and what removing a row or a property takes along. */
import type { Choice, DeepReadonly, Item, ToolHost } from '../../../../../../core/client/portal/tool/kit';
import { type KnowledgeTableDocument, PROJECT, type TableProperty, type TableRow } from '../../document';
import { activeView } from '../operations/views-and-filters';
import type { Related, TableShown } from '../parts';
import { type Linked, itemsOf, lastLinked, withElements } from '../linked';
import { h } from 'preact';
import { type Reach, rolledUp } from '../rollup';
import { type Named, UNNAMED, rowNamed, shownAs } from '../query/values';

export type Doc = DeepReadonly<KnowledgeTableDocument>;

export const emptyTable = (): KnowledgeTableDocument => ({
  properties: [{ id: 'name', name: 'Name', type: 'text', title: true }],
  views: [{ id: 'all', name: 'All' }],
  rows: [],
});

/* The view that shows of a table that cannot be changed, or that is shared with others, by the id of its item: the
   view such a table is left in is not written, so it is of the window. */
const showing = new Map<string, string>();
/* keeps which view of a table is shown */
export const showsView = (key: string, value: string): void => void showing.set(key, value);

/* The place of the view of a table that shows: the view the table was left in, which the table keeps, and for a
   table that cannot be changed or is shared the one that was last chosen in this window. */
export const viewOf = (item: Item, doc: Doc | null | undefined, locked = false): number => {
  if (!doc) {
    return 0;
  }
  const chosen = locked ? showing.get(item.id) : undefined;
  const id = doc.views.some(one => one.id === chosen) ? chosen : activeView(doc);
  return Math.max(
    0,
    doc.views.findIndex(one => one.id === id),
  );
};

export const togetherOf = (host: ToolHost, item: Item): NonNullable<TableShown['together']> => ({
  offer: () => host.collaboration.offer(item),
  presence: () => host.collaboration.presence(item),
  watch: changed => host.collaboration.watch(item, changed),
  report: what => {
    host.collaboration.report(item, what);
  },
  follow: id => {
    host.collaboration.follow(item, id);
  },
});

/* the tables of the project: the items a relation can name rows of */
export const tables = (host: ToolHost): readonly Item[] => host.hierarchy.ofTool('table');

/* What a relation can name, each with what it is called: the rows of this table, of the other knowledge tables, the
   items of the other documents whose items can be linked (as they were last read), and the items of the project; and
   what it names now where that is none of them. */
export const targetsOf = (host: ToolHost, item: Item, now: string | undefined): Choice[] => {
  const others = tables(host).filter(other => other !== item);
  const listed = new Set([item.id, ...others.map(other => other.id)]);
  const targets: Choice[] = [
    ['', 'Rows of this table'],
    ...others.map((other): Choice => [other.id, `Rows of ${other.name}`]),
    ...lastLinked()
      .filter(one => !listed.has(one.itemId))
      .map((one): Choice => [one.itemId, `Items of ${one.name}`]),
    [PROJECT, 'Items of the project'],
  ];
  return now && !targets.some(([id]) => id === now)
    ? [...targets, [now, host.hierarchy.byId(now)?.name ?? now]]
    : targets;
};

/* what the rows a relation names can be shown and searched by: their title, or a property of their table; items are
   shown by their names */
export const showsOf = (related: Related): Choice[] =>
  related.kind === 'rows'
    ? [
        ['', 'Title'],
        ...(related.doc?.properties ?? []).filter(one => !one.title).map((one): Choice => [one.id, one.name]),
      ]
    : [['', 'Name']];

/* The id a relation of a file of before names a row or item by, where it named it by a key (disk.ts, convertLinks):
   a row of a knowledge table by its id where the key is @ and that id, and an item of another document by the id it
   has there, where it has one. */
export const idByKey =
  (host: ToolHost, item: Item, doc: Doc, linked: Linked) =>
  (property: DeepReadonly<TableProperty>, key: string): string | undefined => {
    if (property.target === PROJECT) {
      return undefined;
    }
    const related = relatedTo(host, item, doc, property);
    if (related.kind === 'rows') {
      return key.startsWith('@') && related.doc ? rowNamed(related.doc, key)?.id : undefined;
    }
    const found = itemsOf(linked, property.target).find(one => one.key === key && one.key !== '@');
    return found?.id;
  };

/* whether a table of before is still held as it was: marked converted, or naming a row or item by a key an id is known
   for */
export const keyed = (doc: Doc, idOf: ReturnType<typeof idByKey>): boolean =>
  !!doc.converted ||
  doc.properties.some(
    property =>
      property.type === 'relation' &&
      doc.rows.some(row =>
        row.cells?.some(
          cell =>
            cell.property === property.id &&
            cell.rows?.some(held => {
              const id = idOf(property, held.row);
              return id !== undefined && id !== held.row;
            }),
        ),
      ),
  );

/* the table a relation names rows of, with the item that holds it */
export const relatedTo = (host: ToolHost, item: Item, doc: Doc, property: DeepReadonly<TableProperty>): Related => {
  if (!property.target) {
    return { kind: 'rows', item, doc };
  }
  if (property.target === PROJECT) {
    return { kind: 'project', item: undefined, doc: null };
  }
  const other = host.hierarchy.byId(property.target);
  if (other && !tables(host).includes(other)) {
    return { kind: 'items', item: other, doc: null };
  }
  return { kind: 'rows', item: other, doc: other && host.hierarchy.doc<KnowledgeTableDocument>(other) };
};

/* The table of an item once it is read: nothing for one that cannot be read, and for one the storage does not
   answer for within the time a person waits. */
const tableOf = (host: ToolHost, item: Item): Promise<Doc | null> =>
  new Promise(done => {
    const now = host.hierarchy.doc<KnowledgeTableDocument>(item);
    if (now !== undefined) {
      done(now);
      return;
    }
    const end = (read: Doc | null): void => {
      stop();
      clearTimeout(late);
      done(read);
    };
    /* what is held is looked at without asking again: a reading that failed is not started over and over */
    const stop = host.hierarchy.onArrive(() => {
      if (host.hierarchy.held(item)) {
        end(host.hierarchy.doc<KnowledgeTableDocument>(item) ?? null);
      }
    });
    const late = setTimeout(() => {
      end(null);
    }, 3000);
  });

/* How many rows of the other knowledge tables of the project relate to some rows of a table: each row that names
   one of them in a cell of a relation to that table, once. */
async function relatingTo(host: ToolHost, item: Item, rows: readonly string[]): Promise<number> {
  let count = 0;
  for (const other of tables(host)) {
    if (other.id === item.id) {
      continue;
    }
    const doc = await tableOf(host, other);
    const relations = doc?.properties.filter(one => one.type === 'relation' && one.target === item.id) ?? [];
    if (!doc || !relations.length) {
      continue;
    }
    count += doc.rows.filter(row =>
      row.cells?.some(
        cell => relations.some(one => one.id === cell.property) && cell.rows?.some(one => rows.includes(one.row)),
      ),
    ).length;
  }
  return count;
}

/* Rows of a table are deleted by run; where rows of other tables of the project relate to them, that is said first,
   with how many do (FR-027). Their cells are not changed: they show the rows as not found. */
export function removing(host: ToolHost, item: Item, rows: readonly string[], run: () => void): void {
  void relatingTo(host, item, rows).then(relating => {
    if (!relating) {
      run();
      return;
    }
    const one = relating === 1;
    host.shell.dialog(
      rows.length === 1 ? 'Delete Row' : 'Delete Rows',
      h(
        'p',
        { id: 'km-relating' },
        `${relating} ${one ? 'row' : 'rows'} of other tables ${one ? 'relates' : 'relate'} to ` +
          `${rows.length === 1 ? 'this row' : 'these rows'}. ${one ? 'Its cell keeps' : 'Their cells keep'} what ` +
          `${one ? 'it names' : 'they name'}, and ${one ? 'shows' : 'show'} it as not found.`,
      ),
      'Delete',
      run,
    );
  });
}

/* A row as a relation shows it (shownAs), where a rollup of its table, which is held by holder, is worked out as that
   table shows it. */
export const rowShown = (
  host: ToolHost,
  holder: Item,
  table: Doc,
  shows: string | undefined,
  row: DeepReadonly<TableRow>,
): string =>
  shownAs(table, shows, row, (property, one) => {
    /* a rollup that is shown by way of what it shows itself, round about, shows nothing the second time */
    const working = `${holder.id} ${property.id} ${one.id}`;
    if (rolling.has(working)) {
      return [];
    }
    rolling.add(working);
    try {
      return rolledUp(table, property, one, reachOf(host, holder, table, lastLinked()));
    } finally {
      rolling.delete(working);
    }
  });

/* the rollups being worked out for rowShown, by table, rollup and row */
const rolling = new Set<string>();

/* what a table names outside itself is called: a row of another table as the relation shows it, and an item by its
   name */
export const namesOf = (host: ToolHost, item: Item, doc: Doc): Named => ({
  row: (property, id) => {
    const { item: holder, doc: other } = relatedTo(host, item, doc, property);
    const row = other && rowNamed(other, id);
    return row && holder ? rowShown(host, holder, other, property.shows, row) : undefined;
  },
  item: id => host.hierarchy.byId(id)?.name,
});

/* what a rollup of a table reaches beyond it: the knowledge table of an item where it is one */
export const reachOf = (host: ToolHost, item: Item, doc: Doc, linked: Linked): Reach => ({
  related: property => relatedTo(host, item, doc, property).doc,
  tableOf: id => {
    const other = host.hierarchy.byId(id);
    return other && tables(host).includes(other) ? host.hierarchy.doc<KnowledgeTableDocument>(other) : undefined;
  },
  linked,
  named: id => {
    const other = id === item.id ? item : host.hierarchy.byId(id);
    const table = other && (other === item ? doc : host.hierarchy.doc<KnowledgeTableDocument>(other));
    return other && table ? withElements(namesOf(host, other, table), linked) : UNNAMED;
  },
  itemName: id => host.hierarchy.byId(id)?.name,
  own: item.id,
});
