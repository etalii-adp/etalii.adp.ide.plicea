/* What the Properties say of a view of a knowledge table. */
import {
  type Choice,
  type PropRow,
  type PropSheet,
  type Sheets,
  choice,
  removes,
  typed,
} from '../../../../../../core/client/portal/tool/kit';
import type { KnowledgeTableDocument } from '../../document';
import type { Doc } from './relations';
import { filterBy, filterIn, sortBy } from './property-rows';
import { deleteView } from '../../format/operations/views-and-filters';
import { nth } from '../../../../../../core/platform/present';
import { rowsIn } from '../../format/query/rows';

/** The sheet of a view, by its place among the views; null where there is none. */
export function viewSheet(
  doc: Doc,
  id: string,
  { change, locked, item }: Sheets<KnowledgeTableDocument>,
): PropSheet | null {
  const at = Number(id);
  const view = doc.views[at];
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
      doc.views.length > 1 && removes('view', () => void change(doc => void deleteView(doc, view.id), ''), locked),
    ],
  };
}
