/* Designer: data schemas, with the generated JSON Schema beside it. */
import { h } from 'preact';
import { $$, draw } from '../../common/dom';
import { KINDS, WORD } from '../kinds';
import { byId, readOnlyBy } from '../model';
import { openDoc } from '../open';
import { repaint } from '../repaint';
import { project, storage } from '../storage';
import { offerFor, offers } from '../toolbox';
import type { DeepReadonly, Item, SchemaDocument, SchemaField } from '../types';
import { highlight } from './code';
import { Schema } from './schema.tsx';
import { edit, waiting, type Tool } from './shared';

const jsonType: Record<string, string> = {
  int: 'integer',
  decimal: 'number',
  date: 'string',
  datetime: 'string',
  enum: 'string',
};
/* a schema nothing was written of yet */
const EMPTY: SchemaDocument = { fields: [], settings: { format: 'JSON', version: '1', compat: 'Backward' } };
/* the schemas that show as their JSON Schema, for as long as the page is open */
const asJson = new Set<string>();

/* a field maps to "EntityType.attribute"; it is right when a model defines that attribute */
function mappingExists(mapping: string): boolean {
  if (!mapping) return true;
  const [entityName, attribute] = mapping.split('.');
  for (const item of project.solution.all())
    if (
      item.kind === 'entity' &&
      !item.definedIn &&
      item.name === entityName &&
      item.attributes?.some(attr => attr.startsWith(attribute + ':'))
    )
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
export const schemaTool: Tool = (area, schemaItem) => {
  const doc = project.content.doc<SchemaDocument>(schemaItem);
  if (doc === undefined) {
    waiting(area, schemaItem);
    return;
  }
  const { fields, settings } = doc ?? EMPTY;
  const options = (list: string) => storage.catalogue.options(list);
  const tool = KINDS[schemaItem.kind].tool;
  const change = (by: (doc: SchemaDocument) => void): Promise<unknown> => edit(schemaItem, EMPTY, by);
  /* adds a field of a type, in the designer, and puts the caret in its name, to give it one */
  const add = (type: string): Promise<void> =>
    change(schema => {
      schema.fields.push(['newField', type, false, '', '']);
    }).then(() => {
      asJson.delete(schemaItem.id);
      repaint('editor');
      const added = $$<HTMLInputElement>('input[data-c="0"]', area).pop();
      added?.focus();
      added?.select();
    });
  offers(
    offerFor(
      schemaItem,
      tool ? WORD[tool] : '',
      'the designer',
      [
        {
          title: 'Fields',
          entries: options('field-types').map(type => ({ id: type, label: type, colour: 'teal', square: true })),
        },
      ],
      entry => add(entry),
    ),
  );
  draw(
    area,
    h(Schema, {
      key: schemaItem.id,
      item: schemaItem,
      fields,
      settings,
      json: asJson.has(schemaItem.id) ? highlight(jsonSchema(schemaItem, fields)) : null,
      formats: options('schema-formats'),
      compatibilities: options('schema-compatibility'),
      types: options('field-types'),
      used: (doc?.usedBy ?? []).map(byId).filter((found): found is Item => !!found),
      locked: !!readOnlyBy(schemaItem),
      on: {
        view: json => {
          if (json) asJson.add(schemaItem.id);
          else asJson.delete(schemaItem.id);
          repaint('editor');
        },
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
          }).then(() => repaint('editor'));
        },
        add: () => void add('string'),
        open: item => {
          const to = byId(item.id);
          if (to) openDoc(to);
        },
        mark: (field, maps) => {
          field.classList.toggle('badmap', !mappingExists(maps));
          field.title = mapTitle(maps);
        },
      },
    }),
  );
};
