/* What the Properties say of a property of a knowledge table. */
import { COLOURS, OFFERED, TYPES, signOf } from '../parts';
import {
  type Choice,
  type PropRow,
  type PropSheet,
  type Sheets,
  type ToolHost,
  choice,
  removes,
  typed,
} from '../../../../../../core/client/portal/tool/kit';
import type { KnowledgeTableDocument, TableProperty, TablePropertyKind } from '../../document';
import { type Doc, namesOf, relatedTo, showsOf, targetsOf, viewOf } from './relations';
import { rollupRows, sortBy, tried } from './property-rows';
import { keptIds } from '../../../../../../core/platform/ids';
import type { Outcome } from '../../format/operations/views-and-filters';
import { setRelationLimit, setRelationShows, setRelationTarget } from '../../format/operations/rows';
import { setColumn } from '../../format/operations/groups-and-columns';
import { deleteProperty, optionId, renameProperty } from '../../format/operations/properties';
import { changePropertyType } from '../../format/operations/property-types';
import { nth } from '../../../../../../core/platform/present';

/** The sheet of a property, by its id; null where the table has it no more. */
export function propertySheet(
  host: ToolHost,
  doc: Doc,
  id: string,
  { change, locked, item }: Sheets<KnowledgeTableDocument>,
): PropSheet | null {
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
                    act(table => changePropertyType(table, id, type as TablePropertyKind, namesOf(host, item, doc)));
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
      !property.title && removes('property', () => void change(doc => void deleteProperty(doc, id), ''), locked),
    ],
  };
}
