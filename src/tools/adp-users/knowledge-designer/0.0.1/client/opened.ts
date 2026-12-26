/* Designer: knowledge tables. A table has properties, each of a type, rows with a value for each property, and views
   that each show it in their own way. A relation names rows of a table, this one or another of the project, and a
   link names an item. */
import type { RefObject } from 'preact';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { Together } from './parts';
import type { Presence } from '../../../../../core/client/common/tool/kit';
import type { NestedRow } from './query';
import type { ColumnLook } from './columns';
import { type Of, COLOURS, OFFERED, signOf, TYPES, type Related, type TableShown, type View } from './parts';
import {
  type TableGroup,
  holdsMany,
  listOf,
  optionName,
  rowsIn,
  textOf,
  titleOf,
  rowNamed,
  shownAs,
  UNNAMED,
  valueOf,
  type Named,
  type TableValue,
  KEYS,
  comparesNothing,
  saidOf,
  held,
  comparisonsOf,
  columnsIn,
  groupsIn,
  nestedIn,
} from './query';
import {
  moveGroup,
  activeView,
  addItem,
  addRowNamed,
  addRow as newRow,
  addView,
  Ahead,
  changePropertyType,
  deleteProperty,
  deleteRows,
  deleteView,
  freshId,
  optionId,
  renameProperty,
  setColumn,
  relateByIds,
  setRelationLimit,
  setRelationShows,
  setRelationTarget,
  setRollup,
  switchView,
  type Outcome,
  type Compared,
  duplicateView,
  moveView,
  renameView,
  removeCondition,
  setCondition,
  conditionAt,
} from './operations';
import { h, type VNode } from 'preact';
import { useEffect, useRef, useLayoutEffect, useState } from 'preact/hooks';
import { linkableFrom, start, sheetKeys } from './cells';
import { itemsOf, lastLinked, useLinked, withElements, type Linked } from './linked';
import { rolledUp, rollupCalculations, rollupNames, rollupShows, rollupSources, type Reach } from './rollup';
import { keptIds } from '../../../../../core/platform/ids';
import { calculationName } from './calculations';
import {
  type KnowledgeTableDocument,
  type TableCalculation,
  type TableProperty,
  type TablePropertyKind,
  type TableRow,
  type TableView,
  HIERARCHICAL_NAME,
  PROJECT,
  type TableCell,
  type TableCondition,
  type TableOperator,
  type TableFilter,
} from '../document';
import {
  choice,
  removes,
  typed,
  type Choice,
  type DeepReadonly,
  type Item,
  type PropControl,
  type PropRow,
  type Shown,
  toolBy,
  type Tool,
  type ToolHost,
  type MenuEntry,
  type Collaborator,
  KEYS as SHORTCUTS,
  type KeyScope,
} from '../../../../../core/client/common/tool/kit';
import { placeFrozen, looksOf } from './columns';
import { rowLines } from './rows';
import { present } from '../../../../../core/platform/present';

export type Doc = DeepReadonly<KnowledgeTableDocument>;

const emptyTable = (): KnowledgeTableDocument => ({
  properties: [{ id: 'name', name: 'Name', type: 'text', title: true }],
  views: [{ id: 'all', name: 'All' }],
  rows: [],
});

/* The view that shows of a table that cannot be changed, or that is shared with others, by the id of its item: the
   view such a table is left in is not written, so it is of the window. */
const showing = new Map<string, string>();

/* The place of the view of a table that shows: the view the table was left in, which the table keeps, and for a
   table that cannot be changed or is shared the one that was last chosen in this window. */
const viewOf = (item: Item, doc: Doc | null | undefined, locked = false): number => {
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

const togetherOf = (host: ToolHost, item: Item): NonNullable<TableShown['together']> => ({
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
const tables = (host: ToolHost): readonly Item[] => host.hierarchy.ofTool('table');

/* What a relation can name, each with what it is called: the rows of this table, of the other knowledge tables, the
   items of the other documents whose items can be linked (as they were last read), and the items of the project; and
   what it names now where that is none of them. */
const targetsOf = (host: ToolHost, item: Item, now: string | undefined): Choice[] => {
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
const showsOf = (related: Related): Choice[] =>
  related.kind === 'rows'
    ? [
        ['', 'Title'],
        ...(related.doc?.properties ?? []).filter(one => !one.title).map((one): Choice => [one.id, one.name]),
      ]
    : [['', 'Name']];

/* The id a relation of a file of before names a row or item by, where it named it by a key (disk.ts, convertLinks):
   a row of a knowledge table by its id where the key is @ and that id, and an item of another document by the id it
   has there, where it has one. */
const idByKey =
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
const keyed = (doc: Doc, idOf: ReturnType<typeof idByKey>): boolean =>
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
const relatedTo = (host: ToolHost, item: Item, doc: Doc, property: DeepReadonly<TableProperty>): Related => {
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
function removing(host: ToolHost, item: Item, rows: readonly string[], run: () => void): void {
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
const rowShown = (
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
const namesOf = (host: ToolHost, item: Item, doc: Doc): Named => ({
  row: (property, id) => {
    const { item: holder, doc: other } = relatedTo(host, item, doc, property);
    const row = other && rowNamed(other, id);
    return row && other && holder ? rowShown(host, holder, other, property.shows, row) : undefined;
  },
  item: id => host.hierarchy.byId(id)?.name,
});

/* what a rollup of a table reaches beyond it: the knowledge table of an item where it is one */
const reachOf = (host: ToolHost, item: Item, doc: Doc, linked: Linked): Reach => ({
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

/* What a rollup fetches from, what it shows of each and the calculation of them, in the Properties: a property of
   the table it fetches rows of is chosen, and of linked rows one is named. */
function rollupRows(
  host: ToolHost,
  item: Item,
  doc: Doc,
  property: DeepReadonly<TableProperty>,
  act: (by: (table: KnowledgeTableDocument) => Outcome) => void,
  locked: boolean,
): PropRow[] {
  const reach = reachOf(host, item, doc, lastLinked());
  const id = property.id;
  const shows = rollupShows(doc, property, reach);
  return [
    [
      'Fetches from',
      choice(
        property.via ?? '',
        [['', 'Nothing'], ...rollupSources(doc)],
        via => {
          act(table => setRollup(table, id, { via }));
        },
        locked,
      ),
    ],
    [
      'Shows',
      shows
        ? choice(
            property.shows ?? '',
            shows,
            chosen => {
              act(table => setRollup(table, id, { shows: chosen }));
            },
            locked,
          )
        : typed(
            property.shows ?? '',
            name => {
              act(table => setRollup(table, id, { shows: name }));
            },
            locked,
          ),
    ],
    ...(property.shows === HIERARCHICAL_NAME
      ? [
          [
            'Named by',
            choice(
              property.nameFrom ?? '',
              rollupNames(doc, property, reach),
              nameFrom => {
                act(table => setRollup(table, id, { nameFrom }));
              },
              locked,
            ),
          ] as PropRow,
        ]
      : []),
    [
      'Calculate',
      choice(
        property.calculate ?? '',
        [
          ['', 'Show each'],
          ...rollupCalculations(doc, property, reach).map((one): Choice => [one, calculationName(one)]),
        ],
        calculate => {
          act(table => setRollup(table, id, { calculate: calculate as TableCalculation | '' }));
        },
        locked,
      ),
    ],
  ];
}

/* A row that is added: it has what the view that shows filters by, so it shows there. */
function addRow(doc: KnowledgeTableDocument, view: number): string {
  const id = newRow(doc).made ?? '';
  const row = doc.rows.find(one => one.id === id);
  if (!row) {
    return '';
  }
  const filter = filterIn(doc, doc.views[view]);
  if (filter) {
    const { property: by, is } = filter;
    setValue(
      row,
      by,
      by.type === 'checkbox'
        ? is === 'true'
        : by.type === 'multipleSelection' || by.type === 'relation'
          ? [is].filter(Boolean)
          : by.type === 'number' && is
            ? Number(is)
            : is,
    );
  }
  return `r.${id}`;
}

/* An operation of the table is tried on a copy first: one that is refused says why and nothing is written, and
   neither is one that leaves the table as it is. It answers the table as the operation leaves it, where it is
   written. */
function tried(
  host: ToolHost,
  doc: Doc,
  by: (table: KnowledgeTableDocument) => Outcome,
): KnowledgeTableDocument | undefined {
  return attempted(host, doc, by).after;
}

/* the table of an item as the operations that are on their way to the storage leave it, while there are any */
const aheads = new Map<string, Ahead<KnowledgeTableDocument>>();

const aheadOf = (id: string): Ahead<KnowledgeTableDocument> => {
  const ahead = aheads.get(id) ?? new Ahead<KnowledgeTableDocument>();
  aheads.set(id, ahead);
  return ahead;
};

/* The same, with whether the operation was refused. */
function attempted(
  host: ToolHost,
  doc: Doc,
  by: (table: KnowledgeTableDocument) => Outcome,
): { after?: KnowledgeTableDocument; refused: boolean } {
  const after = structuredClone(doc) as KnowledgeTableDocument;
  const outcome = by(after);
  if (outcome.refused) {
    host.shell.toast(outcome.refused);
  }
  if (outcome.refused) {
    return { refused: true };
  }
  return { after: JSON.stringify(after) === JSON.stringify(doc) ? undefined : after, refused: false };
}

/* the first sort of a view is set or taken away; the sorts after it stay */
function sortBy(view: TableView, sort: { property: string; descending?: boolean } | undefined): void {
  const rest = (view.sorts ?? []).slice(1);
  const sorts = sort
    ? [
        sort.descending ? { property: sort.property, direction: 'descending' as const } : { property: sort.property },
        ...rest,
      ]
    : rest;
  view.sorts = sorts.length ? sorts : undefined;
}

/* the first condition of a view's filter is set or taken away; what is after it stays */
function filterBy(doc: KnowledgeTableDocument, view: TableView, property: string, is: string): void {
  const first = view.filter?.[0];
  const rest = (view.filter ?? []).slice(first && !('conditions' in first) ? 1 : 0);
  const by = doc.properties.find(one => one.id === property);
  const filter = by ? [conditionOf(by, is), ...rest] : rest;
  view.filter = filter.length ? filter : undefined;
}

/* the control that changes the value a row has for a property, in the Properties */
function valueControl(
  host: ToolHost,
  item: Item,
  doc: Doc,
  property: DeepReadonly<TableProperty>,
  value: DeepReadonly<TableValue> | undefined,
  set: (value: TableValue) => void,
  locked: boolean,
): string | PropControl {
  switch (property.type) {
    case 'checkbox':
      return {
        field: value ? 'true' : '',
        tick: true,
        lock: locked,
        set: on => {
          set(!!on);
        },
      };
    case 'selection':
      return choice(
        textOf(value),
        ['', ...new Set([...(property.options ?? []).map(option => option.id), ...listOf(value)])].map(
          (option): Choice => [option, option ? optionName(property, option) : 'None'],
        ),
        set,
        locked,
      );
    case 'multipleSelection': {
      const has = listOf(value);
      return {
        many: has.map((option): Choice => [option, optionName(property, option)]),
        options: (property.options ?? [])
          .filter(option => !has.includes(option.id))
          .map((option): Choice => [option.id, option.name]),
        add: option => {
          set([...has, option]);
        },
        remove: option => {
          set(has.filter(other => other !== option));
        },
        lock: locked,
      };
    }
    case 'relation': {
      /* the rows of the table it names rows of, as it shows them; the items of the document it names items of; or the
         items of the project */
      const related = relatedTo(host, item, doc, property);
      const table = related.doc;
      const offered: Choice[] =
        related.kind === 'project'
          ? host.hierarchy
              .everyItem()
              .filter(other => other !== item && !!other.parent)
              .map((other): Choice => [other.id, other.name])
          : related.kind === 'items'
            ? itemsOf(lastLinked(), property.target)
                .filter(one => one.key !== '@')
                .map((one): Choice => [one.id ?? one.key, one.name])
            : (table?.rows ?? []).map((row): Choice => [
                row.id,
                related.item ? rowShown(host, related.item, present(table, 'table'), property.shows, row) : row.id,
              ]);
      const has = listOf(value);
      if (!holdsMany(property)) {
        return choice(has[0] ?? '', [['', 'Nothing'], ...offered], set, locked);
      }
      const named = (id: string): Choice => offered.find(([one]) => one === id) ?? [id, id];
      return {
        many: has.map(named),
        options: offered.filter(([id]) => !has.includes(id)),
        add: id => {
          set([...has, id]);
        },
        remove: id => {
          set(has.filter(one => one !== id));
        },
        lock: locked,
      };
    }
    case 'number':
      return typed(
        textOf(value),
        text => {
          if (!text) {
            set('');
          } else if (Number.isFinite(Number(text))) {
            set(Number(text));
          }
        },
        locked,
      );
    case 'date':
      return typed(
        textOf(value),
        text => {
          if (!text || /^\d{4}-\d{2}-\d{2}$/.test(text)) {
            set(text);
          }
        },
        locked,
      );
    default:
      return typed(textOf(value), set, locked, property.type === 'text' && !property.title);
  }
}

/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
export const viewWith = ({ Table }: { Table: (props: TableShown) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<KnowledgeTableDocument>({
      /* a table nothing was written of yet shows as an empty one, which a row can be added to */
      View: (shown: Shown<KnowledgeTableDocument>): VNode => {
        const doc = shown.doc ?? emptyTable();
        const linked = useLinked(host, doc);
        /* while the table is shared, which view shows is of each page's own, as of a table that cannot be changed: one
         person who looks at another view takes no one else there */
        const together = togetherOf(host, shown.item);
        const own = shown.locked || !!together.presence();
        const view = viewOf(shown.item, doc, own);
        /* An operation is tried on the table as it is by now: a list that stays open under a cell does one after another,
       each on what the one before it left. While operations before it are still on their way to the storage, that is
       the table as they leave it, so that one that builds on them, as taking away what was just added, is not
       taken for one that changes nothing. */
        const id = shown.item.id;
        const ahead = aheadOf(id);
        const now = (): Doc => ahead.now() ?? host.hierarchy.doc<KnowledgeTableDocument>(shown.item) ?? doc;
        const does: TableShown['does'] = (operation, pick) => {
          /* it is run once to try it and again when its turn comes: each run makes the ids the first made */
          const by = keptIds(operation);
          const { after, refused } = attempted(host, now(), by);
          if (after) {
            /* It is done when its turn comes, on the table as it is by then: something else may have had its turn in
           between, as an Undo, and what is done next is tried on what this was done on (Ahead). */
            const asked = ahead.asked(by, after);
            void shown
              .change(
                table => {
                  void by(table);
                  asked.done(table);
                },
                pick && (() => pick(after)),
              )
              .then(asked.over, asked.over);
          }
          return !refused;
        };
        const act: TableShown['act'] = (by, pick) => void does(by, pick);
        /* A table of before is converted the first time it is opened where it can be changed: what it held as links is
         written as relations, and the rows and items it named by their keys are named by their ids. */
        useEffect(() => {
          if (shown.locked || !shown.doc) {
            return;
          }
          const idOf = idByKey(host, shown.item, shown.doc, linked);
          if (keyed(shown.doc, idOf)) {
            act(table => relateByIds(table, idOf));
          }
        }, [shown.doc, linked, shown.locked]);
        /* A row with a title is made in the table a relation names rows of, and a cell here relates to it. In this
       table that is one change of it; in another table it is one command over both, which one Undo takes back in
       both files (FR-027). Each is tried first, and what is refused says why and writes nothing. */
        const makes: TableShown['makes'] = (property, row, title) => {
          const here = now();
          const { item: other, doc: theirs } = relatedTo(host, shown.item, here, property);
          let made = '';
          const related = (table: KnowledgeTableDocument): Outcome => addItem(table, [row], property.id, made);
          /* the row gets the same id each time it is made: when it is tried and when it is done */
          const named = keptIds((table: KnowledgeTableDocument): Outcome => {
            const added = addRowNamed(table, title);
            made = added.made ?? '';
            return added;
          });
          if (!other || other.id === shown.item.id) {
            const kept = does(table => {
              const added = named(table);
              return added.refused ? added : related(table);
            });
            return kept && made ? made : undefined;
          }
          const why =
            host.hierarchy.lockedWhy(other) ??
            host.hierarchy.unwritable(other) ??
            (theirs ? null : `${other.name} cannot be read.`);
          if (why) {
            host.problems.failed(other, why);
            return undefined;
          }
          if (!theirs || attempted(host, theirs, named).refused) {
            return undefined;
          }
          const mine = attempted(host, here, related);
          if (mine.refused) {
            return undefined;
          }
          /* what is done in this table next, before this is answered, is tried on the table with the row related */
          const over = mine.after ? ahead.put(mine.after) : undefined;
          const madeRow = made;
          void host.shell
            .editSeveral(() => {
              /* worked out again on the two tables as they are when its turn comes */
              const [there, held] = [
                host.hierarchy.doc<KnowledgeTableDocument>(other),
                host.hierarchy.doc<KnowledgeTableDocument>(shown.item),
              ];
              if (!there || !held) {
                return undefined;
              }
              const [theirs2, mine2] = [structuredClone(there), structuredClone(held)] as KnowledgeTableDocument[];
              const added = named(theirs2);
              if (added.refused || added.made !== madeRow) {
                return undefined;
              }
              if (addItem(mine2, [row], property.id, madeRow).refused) {
                return undefined;
              }
              return [
                { item: other, doc: theirs2 },
                { item: shown.item, doc: mine2 },
              ];
            }, `Add ${title.trim()} to ${other.name}`)
            .then(() => {
              over?.();
              shown.pick(shown.picked);
            });
          return madeRow;
        };
        /* Rows are deleted; where rows of other tables of the project relate to them, that is said first, with how
       many do. Their cells are not changed: they show the rows as not found. */
        const remove: TableShown['remove'] = (rows, then) => {
          removing(host, shown.item, rows, () => {
            act(
              table => deleteRows(table, rows),
              () => '',
            );
            then?.();
          });
        };
        const table: TableShown = {
          ...shown,
          doc,
          view,
          names: withElements(namesOf(host, shown.item, doc), linked),
          linked,
          reach: reachOf(host, shown.item, doc, linked),
          related: property => relatedTo(host, shown.item, doc, property),
          tables: tables(host).filter(other => other.id !== shown.item.id),
          linkable: linkableFrom(host.hierarchy.everyItem(), shown.item),
          act,
          does,
          makes,
          remove,
          together,
          /* the view a table is left in is kept with it, so showing another view is a change as any other */
          show: id => {
            const at = doc.views.findIndex(one => one.id === id);
            if (at < 0) {
              return;
            }
            if (own) {
              showing.set(shown.item.id, id);
            }
            if (own || activeView(doc) === id) {
              shown.pick(`v.${at}`);
            } else {
              act(
                table => switchView(table, id),
                () => `v.${at}`,
              );
            }
          },
          add: entry => {
            if (entry === 'view') {
              act(
                table => addView(table),
                after => `v.${after.views.length - 1}`,
              );
              return;
            }
            let made = '';
            void shown.change(
              doc => {
                made = addRow(doc, view);
              },
              () => made,
            );
          },
        };
        return h(Table, table) as VNode;
      },
      empty: emptyTable,
      onto: 'the designer',
      offers: [
        { title: 'Rows', entries: [{ id: 'row', label: 'Row', icon: 'sheet', colour: 'yellow' }] },
        {
          title: 'Properties',
          entries: OFFERED.map(type => ({
            id: type,
            label: TYPES[type].label,
            icon: TYPES[type].icon,
            colour: 'muted',
          })),
        },
        { title: 'Views', entries: [{ id: 'view', label: 'View', icon: 'eye', colour: 'blue' }] },
      ],
      add: (doc, { entry, item }) => {
        if (entry === 'row') {
          return addRow(doc, viewOf(item, doc));
        }
        if (entry === 'view') {
          addView(doc);
          return `v.${doc.views.length - 1}`;
        }
        const type = entry as TablePropertyKind;
        const id = freshId(doc.properties.map(property => property.id));
        doc.properties.push({
          id,
          name: TYPES[type].label,
          type,
          options:
            type === 'selection' || type === 'multipleSelection'
              ? [
                  { id: 'first', name: 'First', colour: COLOURS[0] },
                  { id: 'second', name: 'Second', colour: COLOURS[1] },
                ]
              : undefined,
        });
        return `p.${id}`;
      },
      sheet: (doc, element, sheets) => {
        const [what, ...rest] = element.split('.');
        const id = rest.join('.');
        const { change, locked, item } = sheets;
        if (what === 'r') {
          const row = doc.rows.find(one => one.id === id);
          if (!row) {
            return null;
          }
          return {
            icon: 'sheet',
            title: titleOf(doc, row),
            subtitle: 'Row',
            groups: [
              [
                'Row',
                [
                  ...doc.properties.map((property): PropRow => [
                    property.name,
                    property.type === 'rollup'
                      ? rolledUp(doc, property, row, reachOf(host, item, doc, lastLinked())).join(', ')
                      : valueControl(
                          host,
                          item,
                          doc,
                          property,
                          valueOf(row, property),
                          value =>
                            void change(doc => {
                              const found = doc.rows.find(one => one.id === id);
                              if (found) {
                                setValue(found, property, value);
                              }
                            }),
                          locked,
                        ),
                  ]),
                  ['In', item.name],
                ],
              ],
              removes(
                'row',
                () => {
                  removing(host, item, [id], () => void change(doc => void deleteRows(doc, [id]), ''));
                },
                locked,
              ),
            ],
          };
        }
        if (what === 'p') {
          const property = doc.properties.find(one => one.id === id);
          if (!property) {
            return null;
          }
          const view = viewOf(item, doc, locked);
          const shows = doc.views[view];
          const sorted = shows?.sorts?.[0];
          const set = (by: (property: TableProperty) => void): void =>
            void change(doc => {
              const found = doc.properties.find(one => one.id === id);
              if (found) {
                by(found);
              }
            });
          /* an operation of the table, as on the table itself: one that is refused says why */
          const act = (operation: (table: KnowledgeTableDocument) => Outcome): void => {
            const by = keptIds(operation);
            if (tried(host, doc, by)) {
              void change(table => void by(table));
            }
          };
          const selects = property.type === 'selection' || property.type === 'multipleSelection';
          /* what the view that shows says of the property's column */
          const listed = shows?.columns?.find(one => one.property === id);
          const column = (to: Parameters<typeof setColumn>[3]): void => {
            act(table => (shows ? setColumn(table, shows.id, id, to) : {}));
          };
          return {
            icon: signOf(property).icon,
            title: property.name,
            subtitle: `Property · ${signOf(property).label}`,
            groups: [
              [
                'Property',
                [
                  [
                    'Name',
                    typed(
                      property.name,
                      name => {
                        act(table => renameProperty(table, id, name));
                      },
                      locked,
                    ),
                  ],
                  [
                    'Type',
                    /* the property that names the rows stays that */
                    property.title
                      ? signOf(property).label
                      : choice(
                          property.type,
                          [...new Set([...OFFERED, property.type])].map((type): Choice => [type, TYPES[type].label]),
                          type => {
                            act(table =>
                              changePropertyType(table, id, type as TablePropertyKind, namesOf(host, item, doc)),
                            );
                          },
                          locked,
                        ),
                  ],
                  ...(selects
                    ? [
                        [
                          'Options',
                          typed(
                            (property.options ?? []).map(option => option.name).join(', '),
                            text => {
                              set(found => {
                                const names = [
                                  ...new Set(
                                    text
                                      .split(',')
                                      .map(name => name.trim())
                                      .filter(Boolean),
                                  ),
                                ];
                                /* an option that keeps its name keeps its id and its colour, so the rows that have it
                               still do; a new one gets a new id and a colour by turns */
                                const was = found.options ?? [];
                                const ids = was.map(option => option.id);
                                found.options = names.map((name, i) => {
                                  const same = was.find(option => option.name === name);
                                  if (same) {
                                    return same;
                                  }
                                  const id = optionId(ids);
                                  ids.push(id);
                                  return { id, name, colour: COLOURS[i % COLOURS.length] };
                                });
                              });
                            },
                            locked,
                          ),
                        ] as PropRow,
                      ]
                    : []),
                  ...(property.type === 'relation'
                    ? [
                        [
                          'Relates to',
                          choice(
                            property.target ?? '',
                            targetsOf(host, item, property.target),
                            target => {
                              act(table => setRelationTarget(table, id, target || undefined, item.id));
                            },
                            locked,
                          ),
                        ] as PropRow,
                        [
                          'A cell holds',
                          choice(
                            property.limit ?? '',
                            [
                              ['', 'Any number'],
                              ['one', 'One'],
                            ],
                            limit => {
                              act(table => setRelationLimit(table, id, limit === 'one' ? 'one' : undefined));
                            },
                            locked,
                          ),
                        ] as PropRow,
                        [
                          'Shown by',
                          choice(
                            property.shows ?? '',
                            showsOf(relatedTo(host, item, doc, property)),
                            shows => {
                              act(table => setRelationShows(table, id, shows || undefined));
                            },
                            locked,
                          ),
                        ] as PropRow,
                      ]
                    : []),
                  ...(property.type === 'rollup' ? rollupRows(host, item, doc, property, act, locked) : []),
                  ['In', item.name],
                ],
              ],
              [
                `In the view ${shows?.name ?? ''}`,
                [
                  [
                    'Shows',
                    {
                      field: listed?.visible === false ? '' : 'true',
                      tick: true,
                      lock: locked || !!property.title,
                      set: on => {
                        column({ visible: !!on });
                      },
                    },
                  ],
                  [
                    'Width',
                    typed(
                      listed?.width ? String(listed.width) : '',
                      text => {
                        if (Number.isFinite(Number(text)) && Number(text) > 0) {
                          column({ width: Number(text) });
                        }
                      },
                      locked,
                    ),
                  ],
                  [
                    'Wraps',
                    {
                      field: listed?.wrap ? 'true' : '',
                      tick: true,
                      lock: locked,
                      set: on => {
                        column({ wrap: !!on });
                      },
                    },
                  ],
                  [
                    'Sorts',
                    choice(
                      sorted?.property === id ? (sorted.direction === 'descending' ? 'down' : 'up') : '',
                      [
                        ['', sorted && sorted.property !== id ? 'Not by this property' : 'Not at all'],
                        ['up', 'From low to high'],
                        ['down', 'From high to low'],
                      ],
                      order =>
                        void change(doc => {
                          const found = doc.views[view];
                          if (!found) {
                            return;
                          }
                          if (order) {
                            sortBy(found, { property: id, descending: order === 'down' });
                          } else if (found.sorts?.[0]?.property === id) {
                            sortBy(found, undefined);
                          }
                        }),
                      locked,
                    ),
                  ],
                ],
              ],
              !property.title &&
                removes('property', () => void change(doc => void deleteProperty(doc, id), ''), locked),
            ],
          };
        }
        const at = Number(id);
        const view = what === 'v' ? doc.views[at] : undefined;
        if (!view) {
          return null;
        }
        const filter = filterIn(doc, view);
        const filtered = filter?.property;
        const sorted = view.sorts?.[0];
        const is = (to: string): void =>
          void change(doc => {
            if (filtered) {
              filterBy(doc, doc.views[at], filtered.id, to);
            }
          });
        return {
          icon: 'eye',
          title: view.name,
          subtitle: `View · ${rowsIn(doc, view).length} of ${doc.rows.length} rows`,
          groups: [
            [
              'View',
              [
                [
                  'Name',
                  typed(view.name, name => void change(doc => void (doc.views[at].name = name || 'View')), locked),
                ],
                ['In', item.name],
              ],
            ],
            [
              'Filter',
              [
                [
                  'Only rows whose',
                  choice(
                    filtered?.id ?? '',
                    [['', 'Every row'], ...doc.properties.map((property): Choice => [property.id, property.name])],
                    property =>
                      void change(doc => {
                        filterBy(doc, doc.views[at], property, '');
                      }),
                    locked,
                  ),
                ],
                ...(filter && filtered
                  ? [
                      [
                        'Is',
                        filtered.type === 'checkbox'
                          ? choice(
                              filter.is,
                              [
                                ['true', 'Checked'],
                                ['', 'Not checked'],
                              ],
                              is,
                              locked,
                            )
                          : filtered.options
                            ? choice(
                                filter.is,
                                [['', 'Empty'], ...filtered.options.map((option): Choice => [option.id, option.name])],
                                is,
                                locked,
                              )
                            : typed(filter.is, is, locked),
                      ] as PropRow,
                    ]
                  : []),
              ],
            ],
            [
              'Order',
              [
                [
                  'Sorted by',
                  choice(
                    sorted?.property ?? '',
                    [['', 'Nothing'], ...doc.properties.map((property): Choice => [property.id, property.name])],
                    property =>
                      void change(doc => {
                        const found = doc.views[at];
                        const descending = found.sorts?.[0]?.direction === 'descending';
                        sortBy(found, property ? { property, descending } : undefined);
                      }),
                    locked,
                  ),
                ],
                ...(sorted
                  ? [
                      [
                        'From high to low',
                        {
                          field: sorted.direction === 'descending' ? 'true' : '',
                          tick: true,
                          lock: locked,
                          set: on =>
                            void change(doc => {
                              sortBy(doc.views[at], { property: sorted.property, descending: !!on });
                            }),
                        },
                      ] as PropRow,
                    ]
                  : []),
              ],
            ],
            /* a table keeps one view at least */
            doc.views.length > 1 &&
              removes('view', () => void change(doc => void deleteView(doc, view.id), ''), locked),
          ],
        };
      },
    }),
  );

/* gives a row a value for a property, under the key of the property's type; an empty one is no value, and the row
   has no cell for it then */
export function setValue(
  row: TableRow,
  property: Pick<TableProperty, 'id' | 'type' | 'limit'>,
  value: TableValue,
): void {
  const cells = row.cells ?? [];
  const at = cells.findIndex(cell => cell.property === property.id);
  const list = typeof value === 'object' ? value : [];
  const empty = value === '' || value === false || (typeof value === 'object' && !list.length);
  const cell: TableCell = { property: property.id };
  if (property.type === 'multipleSelection') {
    cell.options = list.map(option => ({ option }));
  } else if (property.type === 'relation') {
    cell.rows = list.map(one => ({ row: one }));
  } else if (property.type === 'checkbox') {
    cell.checked = true;
  } else if (property.type === 'number') {
    cell.number = Number(value);
  } else {
    cell[KEYS[property.type] as 'text'] = String(value);
  }
  if (empty) {
    if (at >= 0) {
      cells.splice(at, 1);
    }
  } else if (at >= 0) {
    cells[at] = cell;
  } else {
    cells.push(cell);
  }
  if (cells.length) {
    row.cells = cells;
  } else {
    delete row.cells;
  }
}

export type Property = DeepReadonly<TableProperty>;

export type Row = DeepReadonly<TableRow>;

/* the condition that asks a property to have a value */
export function conditionOf(property: Property, is: string): TableCondition {
  const by = property.id;
  if (property.type === 'checkbox') {
    return { property: by, operator: is === 'true' ? 'is-checked' : 'is-not-checked' };
  }
  if (!is) {
    return { property: by, operator: 'is-empty' };
  }
  if (property.type === 'multipleSelection') {
    return { property: by, operator: 'contains', options: [{ option: is }] };
  }
  if (property.type === 'relation') {
    return { property: by, operator: 'contains', rows: [{ row: is }] };
  }
  if (property.type === 'number') {
    return Number.isFinite(Number(is))
      ? { property: by, operator: 'equals', number: Number(is) }
      : { property: by, operator: 'is-empty' };
  }
  return { property: by, operator: 'is', [KEYS[property.type]]: is };
}

/* what a comparison is called, between a property and what it is compared with */
export const COMPARES: Record<TableOperator, string> = {
  is: 'is',
  'is-not': 'is not',
  contains: 'contains',
  'does-not-contain': 'does not contain',
  'starts-with': 'starts with',
  'ends-with': 'ends with',
  equals: '=',
  'does-not-equal': '≠',
  'greater-than': '>',
  'less-than': '<',
  'at-least': '≥',
  'at-most': '≤',
  'is-checked': 'is checked',
  'is-not-checked': 'is not checked',
  'is-before': 'is before',
  'is-after': 'is after',
  'is-on-or-before': 'is on or before',
  'is-on-or-after': 'is on or after',
  'is-empty': 'is empty',
  'is-not-empty': 'is not empty',
};

/* What a condition of a filter says, in words: an option by its name, a related row by its title; a group of
   conditions by how many it holds. Nothing for a condition by a property that is gone. */
export function saysOf(doc: Doc, one: DeepReadonly<TableFilter>, names: Named): string {
  if ('conditions' in one) {
    const count = one.conditions.length;
    return `${one.match === 'any' ? 'Any' : 'All'} of ${count} ${count === 1 ? 'condition' : 'conditions'}`;
  }
  const property = doc.properties.find(other => other.id === one.property);
  if (!property) {
    return '';
  }
  const value = comparesNothing(one.operator) ? [] : saidOf(doc, property, held(one, property.type), names);
  return [property.name, COMPARES[one.operator], value.join(', ')].filter(Boolean).join(' ');
}

/* the value a condition compares with, under the key a cell of its property would use; no value is no key */
export function comparedOf(property: Property, value: DeepReadonly<TableValue> | undefined): Compared {
  const list = listOf(value);
  if (!list.length) {
    return {};
  }
  switch (property.type) {
    case 'multipleSelection':
      return { options: list.map(option => ({ option })) };
    case 'relation':
      return { rows: list.map(row => ({ row })) };
    case 'number':
      return { number: Number(list[0]) };
    case 'checkbox':
      return {};
    default:
      return { [KEYS[property.type]]: list[0] };
  }
}

/* the editors of a view, which open one at a time in a popup under what opened them: what each is called, and its
   sign */
export type Editing = 'columns' | 'filter' | 'sort' | 'group';

export const EDITORS: ReadonlyArray<readonly [Editing, string, string]> = [
  ['columns', 'Property visibility', 'eye'],
  ['filter', 'Filter', 'filter'],
  ['sort', 'Sort', 'up'],
  ['group', 'Group', 'list'],
];

export const TITLE_STAYS = 'The column that names a row is always there.';

export const GONE_PROPERTY = 'A property that is no longer in the table';

/* the properties of a table as the lines of a menu, each choosing itself */
export const propertiesAs = (properties: readonly Property[], choose: (property: Property) => void): MenuEntry[] =>
  properties.map(property => ({
    label: property.name,
    icon: signOf(property).icon,
    action: () => {
      choose(property);
    },
  }));

/* a line of the sheet: how tall it is taken to be while it is not drawn, the row it is of, and what draws it */
export interface SheetLine {
  tall: number;
  row?: string;
  draw: () => VNode;
}

/* how tall a row is until one was drawn, and the line of the calculations of a group */
export const ROW_TALL = 33;

export const SUMS_TALL = 27;

export const sumOf = (some: readonly number[]): number => some.reduce((all, one) => all + one, 0);

/* the button the editors are chosen with, which a popup that nothing else opened stands under */
export const SETTINGS = '#km-settings';

/* what the popup of an editor is called */
export const title = (open: string, options: string | undefined): string =>
  open === 'options' ? `Options of ${options ?? ''}` : (EDITORS.find(([editor]) => editor === open)?.[1] ?? '');

/* Whether the last press, before a context menu the press of the right button, was in a field that was being typed
   in: the press itself puts the focus in a field, so what had it is read before. There the browser's own menu opens, and anywhere else on a row its menu. */
let typing = false;

export const pressedIn = (event: MouseEvent): void => {
  const field = (event.target as Element | null)?.closest('input,textarea,[contenteditable="true"]');
  typing =
    !!field && field === document.activeElement && !(field instanceof HTMLInputElement && field.type === 'checkbox');
};

/* what a view filters by: the first condition of its filter, as the property and the value a row has to have for it.
   A tick is "true" or nothing, and nothing is a row without a value. */
export function filterIn(doc: Doc, view: View | undefined): { property: Property; is: string } | undefined {
  const first = view?.filter?.[0];
  if (!first || 'conditions' in first) {
    return undefined;
  }
  const property = doc.properties.find(one => one.id === first.property);
  if (!property) {
    return undefined;
  }
  switch (first.operator) {
    case 'is-checked':
      return { property, is: 'true' };
    case 'is-not-checked':
    case 'is-empty':
      return { property, is: '' };
    case 'is':
    case 'equals':
    case 'contains':
      return { property, is: listOf(held(first, property.type))[0] ?? '' };
    default:
      return undefined;
  }
}

/* a group goes a place up or down among the groups that show: after the one two before it, or after the next */
export const moveAmong = (
  { shown, view }: Of,
  groups: readonly TableGroup[],
  group: TableGroup,
  down: boolean,
): (() => void) | undefined => {
  const showing = groups.filter(one => one.shows || one === group);
  const at = showing.indexOf(group);
  if (down ? at === showing.length - 1 : at === 0) {
    return undefined;
  }
  const after = down ? showing[at + 1].key : showing[at - 2]?.key;
  const keys = groups.map(one => one.key);
  return () => {
    shown.act(table => moveGroup(table, view.id, group.key, keys, after));
  };
};

/* what EditorPopup shows and what its events do, worked out before it is drawn */
export function useEditorPopup({ from, close, children }: { from: string; close: () => void; children: VNode }): {
  box: RefObject<HTMLDivElement | null>;
  children: VNode;
} {
  const box = useRef<HTMLDivElement>(null);
  const closing = useRef(close);
  closing.current = close;
  const placeIt = (): void => {
    const popup = box.current?.firstElementChild as HTMLElement | null;
    const table = box.current?.closest('.km-table');
    if (!popup || !table) {
      return;
    }
    const under = present(
      table.querySelector(from) ?? table.querySelector(SETTINGS) ?? table.querySelector('.km-views'),
      '(table.querySelector(from) ?? table.querySelector(SETTING...',
    );
    const at = under.getBoundingClientRect();
    const size = popup.getBoundingClientRect();
    /* it starts where what opened it starts, or, where it would run past the table, ends where that ends */
    const left = at.left + size.width > table.getBoundingClientRect().right ? at.right - size.width : at.left;
    popup.style.left = `${Math.max(6, Math.min(left, innerWidth - size.width - 6))}px`;
    const below = at.bottom + 4;
    popup.style.top = `${below + size.height > innerHeight - 6 ? Math.max(6, at.top - size.height - 4) : below}px`;
  };
  useLayoutEffect(placeIt);
  useEffect(() => {
    const again = (): void => {
      placeIt();
    };
    const pressed = (event: MouseEvent): void => {
      const target = event.target as Element | null;
      if (!target?.isConnected || box.current?.contains(target)) {
        return;
      }
      if (target.closest('body > .menu, .dlg, .toast, .notice')) {
        return;
      }
      const table = box.current?.closest('.km-table');
      if (table?.querySelector(from)?.contains(target)) {
        return;
      }
      closing.current();
    };
    const key = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || document.querySelector('body > .menu, .dlg')) {
        return;
      }
      if (!box.current?.contains(document.activeElement) && document.activeElement !== document.body) {
        return;
      }
      event.preventDefault();
      closing.current();
    };
    addEventListener('resize', again);
    addEventListener('scroll', again, true);
    document.addEventListener('click', pressed);
    document.addEventListener('keydown', key);
    return () => {
      removeEventListener('resize', again);
      removeEventListener('scroll', again, true);
      document.removeEventListener('click', pressed);
      document.removeEventListener('keydown', key);
    };
  }, [from]);
  return { box, children };
}

/* what Tabs is drawn with (useTabs) */
export interface DrawnTabs {
  picked: string;
  pick: (element: string) => void;
  locked: boolean;
  act: (by: (table: KnowledgeTableDocument) => Outcome, pick?: (after: Doc) => string) => void;
  show: (view: string) => void;
  add: (entry: 'view' | 'row') => void;
  tabOf: (id: string) => (after: Doc) => string;
  lines: (one: View, i: number) => MenuEntry[];
  named: (id: string, field: HTMLInputElement, keep: boolean) => void;
  shown: TableShown;
  doc: Doc;
  naming: string;
}

/* what Tabs shows and what its events do, worked out before it is drawn */
export function useTabs({
  shown,
  doc,
  naming,
  name,
}: {
  shown: TableShown;
  doc: Doc;
  naming: string;
  name: (view: string) => void;
}): DrawnTabs {
  const { picked, pick, locked, act, show, add } = shown;
  /* the element a view is, wherever its tab is afterwards */
  const tabOf =
    (id: string) =>
    (after: Doc): string =>
      `v.${after.views.findIndex(one => one.id === id)}`;
  const lines = (one: View, i: number): MenuEntry[] => {
    const [before, next] = [doc.views[i - 2]?.id, doc.views[i + 1]?.id];
    return [
      {
        label: 'Rename',
        icon: 'edit',
        action: () => {
          name(one.id);
        },
      },
      {
        label: 'Duplicate',
        action: () => {
          act(table => duplicateView(table, one.id));
        },
      },
      '-',
      {
        label: 'Move left',
        disabled: i === 0,
        action: () => {
          act(table => moveView(table, one.id, before), tabOf(one.id));
        },
      },
      {
        label: 'Move right',
        disabled: i === doc.views.length - 1,
        action: () => {
          act(table => moveView(table, one.id, next), tabOf(one.id));
        },
      },
      /* a table keeps one view at least */
      doc.views.length > 1 && '-',
      doc.views.length > 1 && {
        label: 'Delete',
        action: () => {
          act(
            table => deleteView(table, one.id),
            () => '',
          );
        },
      },
    ];
  };
  /* the name that was typed is the view's, unless it is left with Escape; it is asked once */
  const named = (id: string, field: HTMLInputElement, keep: boolean): void => {
    if (field.dataset.done) {
      return;
    }
    field.dataset.done = '1';
    name('');
    if (keep) {
      act(table => renameView(table, id, field.value));
    }
  };
  return { picked, pick, locked, act, show, add, tabOf, lines, named, shown, doc, naming };
}

/* what Items shows and what its events do, worked out before it is drawn */
export function useItems({ shown, doc, view, edit }: Of & { edit: (editor: Editing, from: string) => void }): {
  doc: Doc;
  view: View;
  edit: (editor: Editing, from: string) => void;
  locked: boolean;
  act: (by: (table: KnowledgeTableDocument) => Outcome, pick?: (after: Doc) => string) => void;
  names: Named;
} {
  const { locked, act, names } = shown;
  return { doc, view, edit, locked, act, names };
}

/* what Condition is drawn with (useCondition) */
export type DrawnCondition =
  | {
      stop: 0;
      key: string;
      remove: () => void;
    }
  | {
      stop: 1;
      doc: Doc;
      view: View;
      at: readonly number[];
      condition: DeepReadonly<TableCondition>;
      act: (by: (table: KnowledgeTableDocument) => Outcome, pick?: (after: Doc) => string) => void;
      key: string;
      property: Property;
      remove: () => void;
      first: string;
      set: (to: TableValue) => void;
      offered: readonly TableOperator[];
      choices: ReadonlyArray<readonly [string, string]> | undefined;
      label: string;
    };

/* what Condition shows and what its events do, worked out before it is drawn; ${tag} says which of its returns it reached */
export function useCondition({
  shown,
  doc,
  view,
  at,
  condition,
}: Of & { at: readonly number[]; condition: DeepReadonly<TableCondition> }): DrawnCondition {
  const { act } = shown;
  const key = at.join('.');
  const property = doc.properties.find(one => one.id === condition.property);
  const remove = (): void => void act(table => removeCondition(table, view.id, at));
  if (!property) {
    return { stop: 0 as const, key, remove };
  }
  const value = held(condition, property.type);
  const first = listOf(value)[0] ?? '';
  /* what a condition compares with is set with the comparison the table has for it, and its comparison with the value
     the table has: what was drawn is a moment old when one follows the other fast */
  const set = (to: TableValue): void => {
    act(table =>
      setCondition(
        table,
        view.id,
        at,
        conditionAt(table, view.id, at)?.operator ?? condition.operator,
        comparedOf(property, to),
      ),
    );
  };
  const offered = comparisonsOf(property.type);
  /* the rows a relation chooses from */
  const related = property.type === 'relation' ? shown.related(property).doc : undefined;
  const choices: ReadonlyArray<readonly [string, string]> | undefined =
    property.type === 'selection' || property.type === 'multipleSelection'
      ? (property.options ?? []).map(option => [option.id, option.name] as const)
      : related
        ? related.rows.map(row => [row.id, titleOf(related, row)] as const)
        : undefined;
  const label = `What ${property.name} is compared with`;
  return {
    stop: 1 as const,
    doc,
    view,
    at,
    condition,
    act,
    key,
    property,
    remove,
    first,
    set,
    offered,
    choices,
    label,
  };
}

/* what Conditions is drawn with (useConditions) */
export interface DrawnConditions {
  act: (by: (table: KnowledgeTableDocument) => Outcome, pick?: (after: Doc) => string) => void;
  key: string;
  shown: TableShown;
  doc: Doc;
  view: View;
  path: readonly number[];
  list: ReadonlyArray<DeepReadonly<TableFilter>>;
  match: 'any' | 'all';
}

/* what Conditions shows and what its events do, worked out before it is drawn */
export function useConditions({
  shown,
  doc,
  view,
  path,
  list,
  match,
}: Of & {
  path: readonly number[];
  list: ReadonlyArray<DeepReadonly<TableFilter>>;
  match: 'all' | 'any';
}): DrawnConditions {
  const { act } = shown;
  const key = path.join('.');
  return { act, key, shown, doc, view, path, list, match };
}

/* what Sorts is drawn with (useSorts) */
export interface DrawnSorts {
  act: (by: (table: KnowledgeTableDocument) => Outcome, pick?: (after: Doc) => string) => void;
  sorts: ReadonlyArray<{ readonly property: string; readonly direction?: 'descending' }>;
  unsorted: Property[];
  shown: TableShown;
  doc: Doc;
  view: View;
}

/* what Sorts shows and what its events do, worked out before it is drawn */
export function useSorts({ shown, doc, view }: Of): DrawnSorts {
  const { act } = shown;
  const sorts = view.sorts ?? [];
  const unsorted = doc.properties.filter(property => !sorts.some(sort => sort.property === property.id));
  return { act, sorts, unsorted, shown, doc, view };
}

/* what Groups is drawn with (useGroups) */
export interface DrawnGroups {
  act: (by: (table: KnowledgeTableDocument) => Outcome, pick?: (after: Doc) => string) => void;
  of: Of;
  by: Property | undefined;
  keys: string[];
  shown: TableShown;
  doc: Doc;
  view: View;
  groups: readonly TableGroup[] | undefined;
}

/* what Groups shows and what its events do, worked out before it is drawn */
export function useGroups({
  shown,
  doc,
  view,
  groups,
}: Of & { groups: readonly TableGroup[] | undefined }): DrawnGroups {
  const { act } = shown;
  const of: Of = { shown, doc, view };
  const by = doc.properties.find(property => property.id === view.groupBy);
  const keys = (groups ?? []).map(group => group.key);
  return { act, of, by, keys, shown, doc, view, groups };
}

/* what Table is drawn with (useTable) */
export type DrawnTable =
  | {
      stop: 0;
    }
  | {
      stop: 1;
      shown: TableShown;
      picked: string;
      pick: (element: string) => void;
      locked: boolean;
      add: (entry: 'view' | 'row') => void;
      act: (by: (table: KnowledgeTableDocument) => Outcome, pick?: (after: Doc) => string) => void;
      search: string;
      find: Dispatch<StateUpdater<string>>;
      finding: boolean;
      seek: Dispatch<StateUpdater<boolean>>;
      edit: Dispatch<StateUpdater<'' | 'sort' | 'filter' | 'group' | 'columns'>>;
      naming: string;
      name: Dispatch<StateUpdater<string>>;
      folds: readonly string[];
      fold: Dispatch<StateUpdater<readonly string[]>>;
      renaming: string;
      rename: Dispatch<StateUpdater<string>>;
      opt: Dispatch<StateUpdater<string>>;
      from: string;
      fromAt: Dispatch<StateUpdater<string>>;
      tick: Dispatch<StateUpdater<readonly string[]>>;
      sheet: RefObject<HTMLTableElement | null>;
      wanted: RefObject<{ row: string; column: string; edit?: boolean } | null>;
      adding: RefObject<boolean>;
      seen: { top: number; height: number };
      see: Dispatch<StateUpdater<{ top: number; height: number }>>;
      talls: RefObject<readonly number[]>;
      part: RefObject<{ first: number; last: number } | undefined>;
      lineOf: RefObject<(element: string) => number>;
      together: Together | undefined;
      shared: Presence | null;
      doc: Doc;
      view: View;
      of: Of;
      properties: Property[];
      groups: TableGroup[] | undefined;
      by: Property | undefined;
      nested: NestedRow[] | undefined;
      rows: Row[];
      foldIn: Property;
      beside: (at: number) => readonly Row[];
      look: (property: Property) => ColumnLook;
      pickedBy: Map<string, Collaborator>;
      options: Property | undefined;
      open: string;
      editWith: (editor: '' | 'sort' | 'filter' | 'group' | 'columns', at?: string) => void;
      header: (property: string) => string;
      selected: string[];
      chosen: Set<string>;
      select: (ids: readonly string[], on: boolean) => void;
      madeIn: (after: Doc) => string;
      rowMenu: (event: MouseEvent, row: Row, among: readonly Row[]) => void;
      keys: KeyScope;
      tall: number;
      onContextMenu: (event: MouseEvent) => void;
    };

/* what Table shows and what its events do, worked out before it is drawn; ${tag} says which of its returns it reached */
export function useTable(shown: TableShown): DrawnTable {
  const { picked, pick, locked, add, act } = shown;
  /* what is of the window alone, and gone with it: what is searched for and whether its field shows, the editor that
     is open, the view that is being named, and the groups folded in a table that cannot be changed */
  const [search, find] = useState('');
  const [finding, seek] = useState(false);
  const [editing, edit] = useState<Editing | ''>('');
  const [naming, name] = useState('');
  const [folds, fold] = useState<readonly string[]>([]);
  /* and the property that is being named in its header, the one whose options are open under the bar, and the rows
     that are selected */
  const [renaming, rename] = useState('');
  const [opted, opt] = useState('');
  /* what the open editor's popup stands under: a selector in the table */
  const [from, fromAt] = useState(SETTINGS);
  const [ticked, tick] = useState<readonly string[]>([]);
  /* a frozen column stays as far from the left as the frozen ones before it are wide, which is known once it is drawn;
     the cell of a row that was added from the keys has the focus once the row is drawn; and a row that was added by
     the line under the rows is named next, so its name is typed in once it is drawn */
  const sheet = useRef<HTMLTableElement>(null);
  const wanted = useRef<{ row: string; column: string; edit?: boolean } | null>(null);
  const adding = useRef(false);
  /* a sheet of many lines draws those in sight: how far it is scrolled and how high its place is, as of when the
     lines that are drawn were last other ones; how tall its lines are, and how tall a row was found to be; and the
     row that was last brought in sight because it was picked */
  const [seen, see] = useState({ top: 0, height: innerHeight });
  const talls = useRef<readonly number[]>([]);
  const rowTall = useRef(ROW_TALL);
  const part = useRef<{ first: number; last: number } | undefined>(undefined);
  const shows = useRef('');
  useLayoutEffect(() => {
    placeFrozen(sheet.current);
    const scroller = sheet.current?.parentElement;
    const line = sheet.current?.querySelector<HTMLElement>('tbody > tr[data-el]');
    if (line?.offsetHeight) {
      rowTall.current = line.offsetHeight;
    }
    /* the row that is picked is brought in sight once, where it is not drawn: one that was added, or led to */
    if (scroller && part.current && shown.picked !== shows.current) {
      const at = lineOf.current(shown.picked ?? '');
      if (at >= 0) {
        const [from, to] = [sumOf(talls.current.slice(0, at)), sumOf(talls.current.slice(0, at + 1))];
        const under = sheet.current?.tFoot?.offsetHeight ?? 0;
        const over = sheet.current?.tHead?.offsetHeight ?? 0;
        if (from < scroller.scrollTop) {
          scroller.scrollTop = from;
        } else if (to + over + under > scroller.scrollTop + scroller.clientHeight) {
          scroller.scrollTop = to + over + under - scroller.clientHeight;
        }
      }
    }
    if (adding.current && shown.picked?.startsWith('r.') && shown.picked !== shows.current) {
      adding.current = false;
      if (foldIn) {
        wanted.current = { row: shown.picked.slice(2), column: foldIn.id, edit: true };
      }
    }
    shows.current = shown.picked ?? '';
    const { row, column, edit } = wanted.current ?? {};
    const cell =
      row &&
      column &&
      sheet.current?.querySelector<HTMLElement>(
        `tr[data-el="r.${CSS.escape(row)}"] > td[data-col="${CSS.escape(column)}"]`,
      );
    if (!cell) {
      return;
    }
    wanted.current = null;
    cell.focus();
    if (edit) {
      start(cell);
    }
  });
  const lineOf = useRef<(element: string) => number>(() => -1);
  /* A table shared with others (spec 102): this page draws again whenever what the others do changes, tells them what
     it has picked and how far it is scrolled, and scrolls as far as the one it follows. A page that is scrolled by
     its person follows no one. */
  const { together } = shown;
  const [, again] = useState(0);
  useEffect(
    () =>
      together?.watch(() => {
        again(times => times + 1);
      }),
    [shown.item.id],
  );
  const shared = together?.presence() ?? null;
  useEffect(() => {
    if (shared) {
      together?.report({ selection: picked ? [picked] : [] });
    }
  }, [picked, !!shared]);
  const followed = shared?.following?.view;
  useEffect(() => {
    const scroller = sheet.current?.parentElement;
    if (!followed || !scroller) {
      return;
    }
    scroller.scrollLeft = followed.x;
    scroller.scrollTop = followed.y;
  }, [followed?.x, followed?.y]);
  const doc = shown.doc;
  const view = doc?.views[shown.view] as View | undefined;
  if (!doc || !view) {
    return { stop: 0 as const };
  }
  const of: Of = { shown, doc, view };
  const properties = columnsIn(doc, view);
  const found = rowsIn(doc, view, search, shown.names);
  const groups = groupsIn(doc, view, found, shown.names);
  const by = doc.properties.find(property => property.id === view.groupBy);
  /* a view grouped by the parent relation nests its rows: what is folded is kept with the view, and in a table that
     cannot be changed with the window */
  const nested = nestedIn(
    doc,
    view,
    found,
    locked ? folds.filter(one => one.startsWith(`${view.id}/`)).map(one => one.slice(view.id.length + 1)) : undefined,
  );
  /* the rows that show: all that were found, those that are not under a folded row, or those of the groups that
     show, each once */
  const rows = nested
    ? nested.map(one => one.row)
    : groups
      ? [...new Set(groups.filter(group => group.shows).flatMap(group => group.rows))]
      : found;
  /* the cell a row has its fold in: the one of its title, or the first where the view does not show the title */
  const foldIn = properties.find(property => property.title) ?? properties[0];
  /* the rows a nested row stands among: those under the same row, in the order they show */
  const beside = (at: number): readonly Row[] => {
    if (!nested) {
      return [];
    }
    const depth = nested[at].depth;
    let [from, to] = [at, at];
    while (from > 0 && nested[from - 1].depth >= depth) {
      from--;
    }
    while (to < nested.length - 1 && nested[to + 1].depth >= depth) {
      to++;
    }
    return nested
      .slice(from, to + 1)
      .filter(one => one.depth === depth)
      .map(one => one.row);
  };
  const look = looksOf(view, properties);
  /* the rows the others have picked, each with the first who has */
  const pickedBy = new Map<string, Collaborator>();
  for (const other of shared?.others ?? []) {
    for (const one of other.selection) {
      if (!pickedBy.has(one)) {
        pickedBy.set(one, other);
      }
    }
  }
  /* one thing is open under the bar at a time: an editor of the view, or the options of a selection */
  const options = locked ? undefined : doc.properties.find(property => property.id === opted && property.options);
  const open = locked ? '' : options ? 'options' : editing;
  const editWith = (editor: Editing | '', at = SETTINGS): void => {
    opt('');
    fromAt(at);
    edit(editor);
  };
  const header = (property: string): string => `thead [data-col="${CSS.escape(property)}"]`;
  /* the rows that are selected, of those that show; one that is gone or out of sight is not selected any more */
  const ticks = new Set(ticked);
  const selected = locked ? [] : rows.filter(row => ticks.has(row.id)).map(row => row.id);
  const chosen = new Set(selected);
  const select = (ids: readonly string[], on: boolean): void => {
    tick(on ? [...new Set([...selected, ...ids])] : selected.filter(id => !ids.includes(id)));
  };
  /* a row that is added: the one the table did not have */
  const madeIn = (after: Doc): string => after.rows.find(row => !doc.rows.some(was => was.id === row.id))?.id ?? '';
  /* the context menu of a row, anywhere on it: the menu of its handle (rowLines), on the row picked; in a field that is
     being typed in the browser's own */
  const rowMenu = (event: MouseEvent, row: Row, among: readonly Row[]): void => {
    if (typing) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (picked !== `r.${row.id}`) {
      pick(`r.${row.id}`);
    }
    shown.host.shell.menu(rowLines(of, row, among), event.clientX, event.clientY);
  };
  /* The keys of the sheet (keys.ts): Delete of the rows that are ticked, and otherwise those of the menu of the row
     that is picked where no group holds it; and besides them the keys that move through it, edit a cell (Enter, F2),
     and add a row under the one of a cell (Shift+Enter), where no sort places it. */
  const keys: KeyScope = {
    commands: () => {
      if (locked) {
        return [];
      }
      if (selected.length) {
        return [
          {
            label: 'Delete',
            shortcut: SHORTCUTS.remove,
            action: () => {
              shown.remove(selected);
            },
          },
        ];
      }
      const row = !by && picked.startsWith('r.') ? rows.find(one => `r.${one.id}` === picked) : undefined;
      return row ? rowLines(of, row, rows) : [];
    },
    fields: true,
    keys: event =>
      !locked &&
      sheetKeys(event, {
        addUnder: (row, column, group) => {
          act(
            /* in a group the row gets the value that puts it there, and where a sort gives the order no place */
            table =>
              newRow(table, {
                after: view.sorts?.length ? undefined : row,
                group: by && group !== undefined ? { property: by.id, key: group } : undefined,
              }),
            after => {
              wanted.current = { row: madeIn(after), column };
              return `r.${madeIn(after)}`;
            },
          );
        },
      }),
  };
  /* The lines of the sheet between its headers and what is under it: the rows, and in a view with groups the heading
     of each group, its rows, its line for a new row and its line of calculations. Each is drawn when it is in
     sight, or near it. */
  const tall = rowTall.current;
  /* the context menu of the table: Collaborate, where the page offers it; in a field the browser's own */
  const onContextMenu = (event: MouseEvent): void => {
    const target = event.target as Element | null;
    if (target?.closest('input,textarea,select,[contenteditable="true"]')) {
      return;
    }
    const entry = together?.offer();
    if (!entry) {
      return;
    }
    event.preventDefault();
    shown.host.shell.menu([entry], event.clientX, event.clientY);
  };
  return {
    stop: 1 as const,
    shown,
    picked,
    pick,
    locked,
    add,
    act,
    search,
    find,
    finding,
    seek,
    edit,
    naming,
    name,
    folds,
    fold,
    renaming,
    rename,
    opt,
    from,
    fromAt,
    tick,
    sheet,
    wanted,
    adding,
    seen,
    see,
    talls,
    part,
    lineOf,
    together,
    shared,
    doc,
    view,
    of,
    properties,
    groups,
    by,
    nested,
    rows,
    foldIn,
    beside,
    look,
    pickedBy,
    options,
    open,
    editWith,
    header,
    selected,
    chosen,
    select,
    madeIn,
    rowMenu,
    keys,
    tall,
    onContextMenu,
  };
}
