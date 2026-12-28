/* What the Properties say of a row of a knowledge table. */
import {
  type PropRow,
  type PropSheet,
  type Sheets,
  type ToolHost,
  removes,
} from '../../../../../../core/client/portal/tool/kit';
import type { KnowledgeTableDocument } from '../../document';
import { type Doc, reachOf, removing } from './relations';
import { lastLinked } from '../linked';
import { setValue } from './property-rows';
import { deleteRows } from '../../format/operations/rows';
import { rolledUp } from '../rollup';
import { valueControl } from './value-control';
import { titleOf, valueOf } from '../../format/query/values';

/** The sheet of a row, by its id; null where the table has it no more. */
export function rowSheet(
  host: ToolHost,
  doc: Doc,
  id: string,
  { change, locked, item }: Sheets<KnowledgeTableDocument>,
): PropSheet | null {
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
