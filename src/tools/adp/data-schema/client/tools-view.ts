/* Designer: data schemas. As text a schema is the JSON Schema it stands for. */
import { h } from 'preact';
import { Schema } from './tools-view.tsx';
import type { SchemaDocument, SchemaField } from '../tools-document';
import { capability, host } from '../../../../client/common/tool/host';
import { $$, draw, type DeepReadonly, type Item, type Tool } from '../../../../client/common/tool/kit';
import { highlight } from '../../../designers/code';
/* what this tool needs of the page besides the core of the contract (src/client/common/tool/contract.ts) */
const needs = { toolbox: capability('toolbox') } as const;

const jsonType: Record<string, string> = {
  int: 'integer',
  decimal: 'number',
  date: 'string',
  datetime: 'string',
  enum: 'string',
};
/* a schema nothing was written of yet */
const EMPTY: SchemaDocument = { fields: [], settings: { format: 'JSON', version: '1', compat: 'Backward' } };

/* a field maps to "EntityType.attribute"; it is right when a model defines that attribute */
function mappingExists(mapping: string): boolean {
  if (!mapping) return true;
  const [entityName, attribute] = mapping.split('.');
  for (const item of host.items.ofKind('entity'))
    if (!item.definedIn && item.name === entityName && item.attributes?.some(attr => attr.startsWith(attribute + ':')))
      return true;
  return false;
}
const mapTitle = (mapping: string): string =>
  mappingExists(mapping)
    ? 'Entity type and attribute, such as Meter.serialNumber'
    : 'No ontology model defines ' + mapping;

/* the JSON Schema a schema stands for, as text */
const jsonSchema = (item: Item, fields: DeepReadonly<SchemaField[]>): string =>
  JSON.stringify(
    {
      title: item.name,
      type: 'object',
      required: fields.filter(field => field[2]).map(field => field[0]),
      properties: Object.fromEntries(
        fields.map(field => [
          field[0],
          {
            type: jsonType[field[1]] || field[1],
            ...(field[1] === 'datetime' ? { format: 'date-time' } : field[1] === 'date' ? { format: 'date' } : {}),
            ...(field[1] === 'enum' && field[3]
              ? { enum: field[3].split(' | ') }
              : field[3]
                ? { description: field[3] }
                : {}),
            ...(field[4] ? { 'x-ontology': field[4] } : {}),
          },
        ]),
      ),
    },
    null,
    2,
  );

/* An edit of a field writes the document and leaves the designer as it is, with what is being typed; taking a field
   away or adding one draws it again. */
export const view: Tool = (area, schemaItem) => {
  const doc = host.stores.doc<SchemaDocument>(schemaItem);
  if (doc === undefined) {
    host.documents.waiting(area, schemaItem);
    return;
  }
  const { fields, settings } = doc ?? EMPTY;
  const options = (list: string) => host.stores.options(list);
  const change = (by: (doc: SchemaDocument) => void): Promise<unknown> => host.documents.edit(schemaItem, EMPTY, by);
  /* adds a field of a type, in the designer, and puts the caret in its name, to give it one */
  const add = (type: string): Promise<void> =>
    change(schema => {
      schema.fields.push(['newField', type, false, '', '']);
    }).then(() => {
      host.window.redraw();
      const added = $$<HTMLInputElement>('input[data-c="0"]', area).pop();
      added?.focus();
      added?.select();
    });
  /* as text it is read, and nothing is added to it */
  const asText = host.window.shownAs(schemaItem) === 'text';
  if (!asText)
    needs.toolbox.offers(
      schemaItem,
      'the designer',
      [
        {
          title: 'Fields',
          entries: options('field-types').map(type => ({ id: type, label: type, colour: 'teal', square: true })),
        },
      ],
      entry => add(entry),
    );
  draw(
    area,
    h(Schema, {
      key: schemaItem.id,
      fields,
      settings,
      json: asText ? highlight(jsonSchema(schemaItem, fields)) : null,
      formats: options('schema-formats'),
      compatibilities: options('schema-compatibility'),
      types: options('field-types'),
      used: (doc?.usedBy ?? []).map(host.items.byId).filter((found): found is Item => !!found),
      locked: !!host.items.readOnlyBy(schemaItem),
      on: {
        setting: (setting, value) => {
          void change(schema => {
            schema.settings[setting] = value;
          });
        },
        text: (at, column, value) => {
          void change(schema => {
            schema.fields[at][column] = value;
          });
        },
        required: (at, on) => {
          void change(schema => {
            schema.fields[at][2] = on;
          });
        },
        remove: at => {
          void change(schema => {
            schema.fields.splice(at, 1);
          }).then(() => host.window.redraw());
        },
        add: () => void add('string'),
        open: host.open.openNow,
        mark: (field, maps) => {
          field.classList.toggle('badmap', !mappingExists(maps));
          field.title = mapTitle(maps);
        },
      },
    }),
  );
};

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'form'] as const;
/* its text is the JSON Schema it stands for, which it shows itself */
export const ownText = true;

/* the small picture on the card of an item of it on a canvas */
export { Thumb as thumb } from './tools-view.tsx';
