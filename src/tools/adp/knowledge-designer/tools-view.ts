/* Designer: knowledge tables. A table has properties, each of a type, rows with a value for each property, and views
   that each show it in their own way. A relation names rows of a table, this one or another of the project, and a
   link names an item. */
import { h, type VNode } from 'preact';
import { KINDS } from '../../../ide/kinds';
import { byId } from '../../../ide/model';
import { project } from '../../../ide/storage';
import type { Choice, DeepReadonly, Item, PropControl, PropRow } from '../../../ide/types';
import { choice, editor, removes, typed, type Shown } from '../../../ide/tools/shared';
import { COLOURS, listOf, rowsIn, setValue, Table, textOf, titleOf, TYPES, type TableShown } from './tools-view.tsx';
import type { KnowledgeTableDocument, TableProperty, TablePropertyType, TableValue } from './tools-document';

type Doc = DeepReadonly<KnowledgeTableDocument>;

const emptyTable = (): KnowledgeTableDocument => ({
  properties: [{ id: 'name', name: 'Name', type: 'title' }],
  rows: [],
  views: [{ name: 'All' }],
});
/* a name nothing of a list has yet: a word and a number */
const fresh = (taken: readonly string[], word: string): string => {
  let number = taken.length + 1;
  while (taken.includes(word + number)) number++;
  return word + number;
};
/* the view of each table that shows, by the id of its item */
const showing = new Map<string, number>();
const viewOf = (item: Item, doc: Doc | null | undefined): number =>
  Math.min(showing.get(item.id) ?? 0, Math.max(0, (doc?.views.length ?? 1) - 1));

/* the tables of the project: the items a relation can name rows of */
const tables = (): Item[] => [...project.solution.all()].filter(item => KINDS[item.kind].tool === 'table');
/* the table a relation names rows of, with the item that holds it */
const relatedTo = (
  item: Item,
  doc: Doc,
  property: DeepReadonly<TableProperty>,
): { item: Item | undefined; doc: Doc | null | undefined } => {
  if (!property.target) return { item, doc };
  const other = byId(property.target);
  return { item: other, doc: other && project.content.doc<KnowledgeTableDocument>(other) };
};

/* A row that is added: it has what the view that shows filters by, so it shows there. */
function addRow(doc: KnowledgeTableDocument, view: number): string {
  const id = fresh(
    doc.rows.map(row => row.id),
    'row',
  );
  const row = { id, values: {} as Record<string, TableValue> };
  const filter = doc.views[view]?.filter;
  const by = doc.properties.find(property => property.id === filter?.property);
  if (filter && by)
    setValue(
      row,
      by.id,
      by.type === 'checkbox'
        ? filter.is === 'true'
        : by.type === 'multipleSelection' || by.type === 'relation'
          ? [filter.is].filter(Boolean)
          : filter.is,
    );
  doc.rows.push(row);
  return `r.${id}`;
}

/* the control that changes the value a row has for a property, in the Properties */
function valueControl(
  item: Item,
  doc: Doc,
  property: DeepReadonly<TableProperty>,
  value: DeepReadonly<TableValue> | undefined,
  set: (value: TableValue) => void,
  locked: boolean,
): string | PropControl {
  switch (property.type) {
    case 'checkbox':
      return { field: value ? 'true' : '', tick: true, lock: locked, set: on => set(!!on) };
    case 'selection':
      return choice(
        textOf(value),
        ['', ...new Set([...(property.options ?? []).map(option => option.name), ...listOf(value)])].map(
          (option): Choice => [option, option || 'None'],
        ),
        set,
        locked,
      );
    case 'multipleSelection': {
      const has = listOf(value);
      return {
        many: has.map((option): Choice => [option, option]),
        options: (property.options ?? [])
          .filter(option => !has.includes(option.name))
          .map((option): Choice => [option.name, option.name]),
        add: option => set([...has, option]),
        remove: option => set(has.filter(other => other !== option)),
        lock: locked,
      };
    }
    case 'relation': {
      const has = listOf(value);
      const other = relatedTo(item, doc, property).doc;
      const named = (id: string): Choice => {
        const row = other?.rows.find(one => one.id === id);
        return [id, row && other ? titleOf(other, row) : id];
      };
      return {
        many: has.map(named),
        options: (other?.rows ?? []).filter(row => !has.includes(row.id)).map(row => named(row.id)),
        add: id => set([...has, id]),
        remove: id => set(has.filter(one => one !== id)),
        lock: locked,
      };
    }
    case 'link':
      return choice(
        textOf(value),
        [
          ['', 'Nothing'],
          ...[...project.solution.all()]
            .filter(other => other !== item && !!other.parent && !other.pseudo)
            .map((other): Choice => [other.id, other.name]),
        ],
        set,
        locked,
      );
    case 'number':
      return typed(
        textOf(value),
        text => {
          if (!text) set('');
          else if (Number.isFinite(Number(text))) set(Number(text));
        },
        locked,
      );
    case 'date':
      return typed(
        textOf(value),
        text => {
          if (!text || /^\d{4}-\d{2}-\d{2}$/.test(text)) set(text);
        },
        locked,
      );
    default:
      return typed(textOf(value), set, locked, property.type === 'text');
  }
}

export const view = editor<KnowledgeTableDocument>({
  /* a table nothing was written of yet shows as an empty one, which a row can be added to */
  View: (shown: Shown<KnowledgeTableDocument>): VNode => {
    const doc = shown.doc ?? emptyTable();
    const element = /^v\.(\d+)$/.exec(shown.picked);
    if (element) showing.set(shown.item.id, Number(element[1]));
    const view = viewOf(shown.item, doc);
    const table: TableShown = {
      ...shown,
      doc,
      view,
      related: property => relatedTo(shown.item, doc, property),
      add: entry => {
        let made = '';
        void shown.change(
          doc => {
            if (entry === 'row') made = addRow(doc, view);
            else
              made = `v.${
                doc.views.push({
                  name: fresh(
                    doc.views.map(one => one.name),
                    'View ',
                  ),
                }) - 1
              }`;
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
      entries: (Object.keys(TYPES) as TablePropertyType[])
        .filter(type => type !== 'title')
        .map(type => ({ id: type, label: TYPES[type].label, icon: TYPES[type].icon, colour: 'muted' })),
    },
    { title: 'Views', entries: [{ id: 'view', label: 'View', icon: 'eye', colour: 'blue' }] },
  ],
  add: (doc, { entry, item }) => {
    if (entry === 'row') return addRow(doc, viewOf(item, doc));
    if (entry === 'view')
      return `v.${
        doc.views.push({
          name: fresh(
            doc.views.map(one => one.name),
            'View ',
          ),
        }) - 1
      }`;
    const type = entry as TablePropertyType;
    const id = fresh(
      doc.properties.map(property => property.id),
      'property',
    );
    doc.properties.push({
      id,
      name: TYPES[type].label,
      type,
      options:
        type === 'selection' || type === 'multipleSelection'
          ? [
              { name: 'First', colour: COLOURS[0] },
              { name: 'Second', colour: COLOURS[1] },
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
      if (!row) return null;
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
                valueControl(
                  item,
                  doc,
                  property,
                  row.values[property.id],
                  value =>
                    void change(doc => {
                      const found = doc.rows.find(one => one.id === id);
                      if (found) setValue(found, property.id, value);
                    }),
                  locked,
                ),
              ]),
              ['In', item.name],
            ],
          ],
          removes(
            'row',
            () =>
              void change(doc => {
                doc.rows = doc.rows.filter(one => one.id !== id);
                /* a relation of this table to itself no longer names the row */
                for (const property of doc.properties)
                  if (property.type === 'relation' && !property.target)
                    for (const other of doc.rows)
                      setValue(
                        other,
                        property.id,
                        listOf(other.values[property.id]).filter(one => one !== id),
                      );
              }, ''),
            locked,
          ),
        ],
      };
    }
    if (what === 'p') {
      const property = doc.properties.find(one => one.id === id);
      if (!property) return null;
      const view = viewOf(item, doc);
      const shows = doc.views[view];
      const set = (by: (property: TableProperty) => void): void =>
        void change(doc => {
          const found = doc.properties.find(one => one.id === id);
          if (found) by(found);
        });
      const selects = property.type === 'selection' || property.type === 'multipleSelection';
      return {
        icon: TYPES[property.type].icon,
        title: property.name,
        subtitle: `Property · ${TYPES[property.type].label}`,
        groups: [
          [
            'Property',
            [
              ['Name', typed(property.name, name => set(found => void (found.name = name || 'Property')), locked)],
              [
                'Type',
                /* the property that names the rows stays that */
                property.type === 'title'
                  ? TYPES.title.label
                  : choice(
                      property.type,
                      (Object.keys(TYPES) as TablePropertyType[])
                        .filter(type => type !== 'title')
                        .map((type): Choice => [type, TYPES[type].label]),
                      type => set(found => void (found.type = type as TablePropertyType)),
                      locked,
                    ),
              ],
              ...(selects
                ? [
                    [
                      'Options',
                      typed(
                        (property.options ?? []).map(option => option.name).join(', '),
                        text =>
                          set(found => {
                            const names = [
                              ...new Set(
                                text
                                  .split(',')
                                  .map(name => name.trim())
                                  .filter(Boolean),
                              ),
                            ];
                            found.options = names.map((name, i) => ({
                              name,
                              colour:
                                found.options?.find(option => option.name === name)?.colour ??
                                COLOURS[i % COLOURS.length],
                            }));
                          }),
                        locked,
                      ),
                    ] as PropRow,
                  ]
                : []),
              ...(property.type === 'relation'
                ? [
                    [
                      'Rows of',
                      choice(
                        property.target ?? '',
                        [
                          ['', 'This table'],
                          ...tables()
                            .filter(other => other !== item)
                            .map((other): Choice => [other.id, other.name]),
                        ],
                        target => set(found => void (found.target = target || undefined)),
                        locked,
                      ),
                    ] as PropRow,
                  ]
                : []),
              ['In', item.name],
            ],
          ],
          [
            `In the view ${shows?.name ?? ''}`,
            [
              [
                'Shows',
                {
                  field: shows?.hidden?.includes(id) ? '' : 'true',
                  tick: true,
                  lock: locked || property.type === 'title',
                  set: on =>
                    void change(doc => {
                      const found = doc.views[view];
                      if (!found) return;
                      const hidden = (found.hidden ?? []).filter(one => one !== id);
                      if (!on) hidden.push(id);
                      found.hidden = hidden.length ? hidden : undefined;
                    }),
                },
              ],
              [
                'Sorts',
                choice(
                  shows?.sort?.property === id ? (shows.sort.descending ? 'down' : 'up') : '',
                  [
                    ['', shows?.sort && shows.sort.property !== id ? 'Not by this property' : 'Not at all'],
                    ['up', 'From low to high'],
                    ['down', 'From high to low'],
                  ],
                  order =>
                    void change(doc => {
                      const found = doc.views[view];
                      if (!found) return;
                      if (order) found.sort = { property: id, descending: order === 'down' || undefined };
                      else if (found.sort?.property === id) found.sort = undefined;
                    }),
                  locked,
                ),
              ],
            ],
          ],
          property.type !== 'title' &&
            removes(
              'property',
              () =>
                void change(doc => {
                  doc.properties = doc.properties.filter(one => one.id !== id);
                  for (const row of doc.rows) delete row.values[id];
                  for (const one of doc.views) {
                    if (one.sort?.property === id) one.sort = undefined;
                    if (one.filter?.property === id) one.filter = undefined;
                    if (one.hidden) one.hidden = one.hidden.filter(other => other !== id);
                  }
                }, ''),
              locked,
            ),
        ],
      };
    }
    const at = Number(id);
    const view = what === 'v' ? doc.views[at] : undefined;
    if (!view) return null;
    const filtered = doc.properties.find(property => property.id === view.filter?.property);
    return {
      icon: 'eye',
      title: view.name,
      subtitle: `View · ${rowsIn(doc, view).length} of ${doc.rows.length} rows`,
      groups: [
        [
          'View',
          [
            ['Name', typed(view.name, name => void change(doc => void (doc.views[at].name = name || 'View')), locked)],
            ['In', item.name],
          ],
        ],
        [
          'Filter',
          [
            [
              'Only rows whose',
              choice(
                view.filter?.property ?? '',
                [['', 'Every row'], ...doc.properties.map((property): Choice => [property.id, property.name])],
                property =>
                  void change(doc => void (doc.views[at].filter = property ? { property, is: '' } : undefined)),
                locked,
              ),
            ],
            ...(view.filter && filtered
              ? [
                  [
                    'Is',
                    filtered.type === 'checkbox'
                      ? choice(
                          view.filter.is,
                          [
                            ['true', 'Checked'],
                            ['', 'Not checked'],
                          ],
                          is => void change(doc => void (doc.views[at].filter!.is = is)),
                          locked,
                        )
                      : filtered.options
                        ? choice(
                            view.filter.is,
                            [['', 'Empty'], ...filtered.options.map((option): Choice => [option.name, option.name])],
                            is => void change(doc => void (doc.views[at].filter!.is = is)),
                            locked,
                          )
                        : typed(view.filter.is, is => void change(doc => void (doc.views[at].filter!.is = is)), locked),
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
                view.sort?.property ?? '',
                [['', 'Nothing'], ...doc.properties.map((property): Choice => [property.id, property.name])],
                property =>
                  void change(
                    doc =>
                      void (doc.views[at].sort = property
                        ? { property, descending: doc.views[at].sort?.descending }
                        : undefined),
                  ),
                locked,
              ),
            ],
            ...(view.sort
              ? [
                  [
                    'From high to low',
                    {
                      field: view.sort.descending ? 'true' : '',
                      tick: true,
                      lock: locked,
                      set: on => void change(doc => void (doc.views[at].sort!.descending = !!on || undefined)),
                    },
                  ] as PropRow,
                ]
              : []),
          ],
        ],
        /* a table keeps one view at least */
        doc.views.length > 1 &&
          removes(
            'view',
            () =>
              void change(doc => {
                doc.views.splice(at, 1);
                showing.set(item.id, Math.max(0, at - 1));
              }, ''),
            locked,
          ),
      ],
    };
  },
});
