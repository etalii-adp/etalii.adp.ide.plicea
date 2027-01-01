/* What changes a data schema, as plain functions: the designer on the page, the Toolbox, the Properties and the agent's
   functions make every change with these, so that all of them do the same. A field is named by its place: f.<field>. */
import { nonEmpty, nth } from '../../../../../core/platform/present';
import type { DeepReadonly } from '../../../../../core/platform/shapes';
import type { SchemaDocument } from '../document';

export const fieldElement = (at: number): string => `f.${at}`;
/** The place of the field an element names; undefined where there is none. */
export function fieldAt(doc: DeepReadonly<SchemaDocument>, element: string): number | undefined {
  const [what, at] = element.split('.');
  return what === 'f' && doc.fields[Number(at)] ? Number(at) : undefined;
}
/** Every field with what it is known by: its name. */
export const fieldsOf = (doc: DeepReadonly<SchemaDocument>): Array<[element: string, name: string]> =>
  doc.fields.map(([name], at) => [fieldElement(at), name]);

export interface FieldChange {
  name?: string | undefined;
  type?: string | undefined;
  required?: boolean | undefined;
  constraint?: string | undefined;
  mapsTo?: string | undefined;
}
/** Says something else of a field, and leaves what is not given as it is; an empty name is not taken. */
export function setField(doc: SchemaDocument, at: number, change: FieldChange): void {
  const field = nth(doc.fields, at);
  field[0] = nonEmpty(change.name?.trim()) ?? field[0];
  field[1] = nonEmpty(change.type) ?? field[1];
  field[2] = change.required ?? field[2];
  field[3] = change.constraint?.trim() ?? field[3];
  field[4] = change.mapsTo?.trim() ?? field[4];
}
/** Adds a field, behind the one at a place or as the last, and answers its place. */
export function addField(doc: SchemaDocument, type: string, name?: string, after = doc.fields.length - 1): number {
  const names = doc.fields.map(field => field[0]);
  let free = nonEmpty(name?.trim()) ?? 'newField';
  for (let count = 2; !name && names.includes(free); count++) {
    free = `newField${count}`;
  }
  doc.fields.splice(after + 1, 0, [free, type, false, '', '']);
  return after + 1;
}
/** Puts a field at another place. */
export function moveField(doc: SchemaDocument, from: number, to: number): void {
  doc.fields.splice(to, 0, ...doc.fields.splice(from, 1));
}
/** Takes fields away. */
export function removeFields(doc: SchemaDocument, elements: readonly string[]): void {
  const gone = new Set(elements);
  doc.fields = doc.fields.filter((_, at) => !gone.has(fieldElement(at)));
}

const JSON_TYPES: Readonly<Record<string, string>> = {
  int: 'integer',
  decimal: 'number',
  date: 'string',
  datetime: 'string',
  enum: 'string',
};
/** The JSON Schema a schema stands for, as text. */
export const jsonSchema = (title: string, { fields }: DeepReadonly<SchemaDocument>): string =>
  JSON.stringify(
    {
      title,
      type: 'object',
      required: fields.filter(field => field[2]).map(field => field[0]),
      properties: Object.fromEntries(
        fields.map(([name, type, , constraint, mapsTo]) => [
          name,
          {
            type: nonEmpty(JSON_TYPES[type]) ?? type,
            ...(type === 'datetime' ? { format: 'date-time' } : type === 'date' ? { format: 'date' } : {}),
            ...(type === 'enum' && constraint
              ? { enum: constraint.split(' | ') }
              : constraint
                ? { description: constraint }
                : {}),
            ...(mapsTo ? { 'x-ontology': mapsTo } : {}),
          },
        ]),
      ),
    },
    null,
    2,
  );
