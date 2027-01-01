/* What the Properties say of the field of a schema that is chosen, each part of it changed there. */
import {
  choice,
  removes,
  typed,
  type Choice,
  type DeepReadonly,
  type PropSheet,
  type Sheets,
} from '../../../../../core/client/portal/tool/kit';
import { nth } from '../../../../../core/platform/present';
import { FIELD_TYPES, type SchemaDocument } from '../document';
import { fieldAt, fieldElement, moveField, removeFields, setField, type FieldChange } from '../format/operations';
import { mappingsOf } from './mappings';

/** The sheet of a field; nothing where there is none. */
export function fieldSheet(
  doc: DeepReadonly<SchemaDocument>,
  element: string,
  { host, change, locked }: Sheets<SchemaDocument>,
): PropSheet | null {
  const at = fieldAt(doc, element);
  if (at === undefined) {
    return null;
  }
  const [name, type, required, constraint, mapsTo] = nth(doc.fields, at);
  const set = (to: FieldChange): void =>
    void change(now => {
      setField(now, at, to);
    }, element);
  const text = (value: string, of: (value: string) => FieldChange) =>
    typed(
      value,
      to => {
        set(of(to));
      },
      locked,
    );
  const { all } = mappingsOf(host);
  return {
    icon: 'braces',
    title: name,
    subtitle: 'Field',
    groups: [
      [
        'Field',
        [
          ['Name', text(name, to => ({ name: to }))],
          [
            'Type',
            choice(
              type,
              [...new Set([type, ...FIELD_TYPES])],
              to => {
                set({ type: to });
              },
              locked,
            ),
          ],
          [
            'Required',
            {
              field: required ? 'true' : '',
              set: to => {
                set({ required: to === 'true' });
              },
              lock: locked,
              tick: true,
            },
          ],
          ['Constraint', text(constraint, to => ({ constraint: to }))],
          [
            'Maps to',
            choice(
              mapsTo,
              [
                ['', 'Nothing'],
                ...[...new Set([...(mapsTo ? [mapsTo] : []), ...all])].map((one): Choice => [one, one]),
              ],
              to => {
                set({ mapsTo: to });
              },
              locked,
            ),
          ],
          [
            'Place',
            choice(
              String(at),
              doc.fields.map((_, place): Choice => [String(place), String(place + 1)]),
              to => {
                void change(
                  now => {
                    moveField(now, at, Number(to));
                  },
                  fieldElement(Number(to)),
                );
              },
              locked,
            ),
          ],
        ],
      ],
      removes(
        'field',
        () =>
          void change(now => {
            removeFields(now, [element]);
          }, ''),
        locked,
      ),
    ],
  };
}
