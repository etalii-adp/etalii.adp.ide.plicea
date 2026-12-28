/* The knowledge table as the page opens it: its items, its toolbox and its properties. */
import { followElements } from '../follow';
import { COLOURS, OFFERED, TYPES, type TableShown, signOf } from '../parts';
import { type VNode, h } from 'preact';
import {
  type Choice,
  type PropRow,
  type Shown,
  type Tool,
  choice,
  removes,
  toolBy,
  typed,
} from '../../../../../../core/client/portal/tool/kit';
import type { KnowledgeTableDocument, TableProperty, TablePropertyKind } from '../../document';
import {
  type Doc,
  emptyTable,
  idByKey,
  keyed,
  namesOf,
  reachOf,
  relatedTo,
  removing,
  showsOf,
  showsView,
  tables,
  targetsOf,
  togetherOf,
  viewOf,
} from './relations';
import { lastLinked, useLinked, withElements } from '../linked';
import { addRow, aheadOf, attempted, filterBy, filterIn, rollupRows, setValue, sortBy, tried } from './property-rows';
import { keptIds } from '../../../../../../core/platform/ids';
import { useEffect } from 'preact/hooks';
import { addRowNamed, relateByIds } from '../operations';
import { type Outcome, activeView, addView, deleteView, freshId, switchView } from '../operations/views-and-filters';
import { addItem, deleteRows, setRelationLimit, setRelationShows, setRelationTarget } from '../operations/rows';
import { linkableFrom } from '../sheet/cells';
import { rowsIn, titleOf, valueOf } from '../query';
import { rolledUp } from '../rollup';
import { valueControl } from './value-control';
import { setColumn } from '../operations/groups-and-columns';
import { deleteProperty, optionId, renameProperty } from '../operations/properties';
import { changePropertyType } from '../operations/property-types';
import { leading, nth } from '../../../../../../core/platform/present';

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
              const [theirs2, mine2] = leading(
                [structuredClone(there), structuredClone(held)] as KnowledgeTableDocument[],
                2,
              );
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
              showsView(shown.item.id, id);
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
      follow: followElements,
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
                  { id: 'first', name: 'First', colour: nth(COLOURS, 0) },
                  { id: 'second', name: 'Second', colour: nth(COLOURS, 1) },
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
                                  return { id, name, colour: nth(COLOURS, i % COLOURS.length) };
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
              filterBy(doc, nth(doc.views, at), filtered.id, to);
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
                  typed(view.name, name => void change(doc => void (nth(doc.views, at).name = name || 'View')), locked),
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
                        filterBy(doc, nth(doc.views, at), property, '');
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
                        const found = nth(doc.views, at);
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
                              sortBy(nth(doc.views, at), { property: sorted.property, descending: !!on });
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
