import { type VNode, h } from 'preact';
import type { SchemaDocument, SchemaField, SchemaSettings } from '../document';
import {
  $$,
  draw,
  type DeepReadonly,
  type Item,
  type Tool,
  type ToolHost,
} from '../../../../../core/client/common/tool/kit';
import { highlight } from '../../../../base/library-designers/0.0.1/client/public';
import { nonEmpty, nth } from '../../../../../core/platform/present';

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
function mappingExists(host: ToolHost, mapping: string): boolean {
  if (!mapping) {
    return true;
  }
  const [entityName, attribute] = mapping.split('.');
  for (const item of host.hierarchy.ofKind('entity')) {
    if (
      !item.definedIn &&
      item.name === entityName &&
      item.attributes?.some(attr => attr.startsWith(attribute + ':'))
    ) {
      return true;
    }
  }
  return false;
}

const mapTitle = (host: ToolHost, mapping: string): string =>
  mappingExists(host, mapping)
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
            type: nonEmpty(jsonType[field[1]]) ?? field[1],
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
/* the tool, drawn with the components of its template (view.tsx), which hands them in */
export const viewWith =
  ({
    Schema,
  }: {
    Schema: (props: {
      host: ToolHost;
      fields: DeepReadonly<SchemaField[]>;
      settings: DeepReadonly<SchemaSettings>;
      json: string | null;
      formats: readonly string[];
      compatibilities: readonly string[];
      types: readonly string[];
      used: readonly Item[];
      locked: boolean;
      on: SchemaActions;
    }) => VNode;
  }): Tool =>
  (area, schemaItem, host) => {
    const doc = host.hierarchy.doc<SchemaDocument>(schemaItem);
    if (doc === undefined) {
      host.shell.waiting(area, schemaItem);
      return;
    }
    const { fields, settings } = doc ?? EMPTY;
    const options = (list: string) => host.hierarchy.options(list);
    const change = (by: (doc: SchemaDocument) => void): Promise<unknown> => host.shell.edit(schemaItem, EMPTY, by);
    /* adds a field of a type, in the designer, and puts the caret in its name, to give it one */
    const add = (type: string): Promise<void> =>
      change(schema => {
        schema.fields.push(['newField', type, false, '', '']);
      }).then(() => {
        host.shell.redraw();
        const added = $$<HTMLInputElement>('input[data-c="0"]', area).pop();
        added?.focus();
        added?.select();
      });
    /* as text it is read, and nothing is added to it */
    const asText = host.shell.shownAs(schemaItem) === 'text';
    if (!asText) {
      host.toolbox.offers(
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
    }
    draw(
      area,
      h(Schema, {
        host,
        key: schemaItem.id,
        fields,
        settings,
        json: asText ? highlight(jsonSchema(schemaItem, fields)) : null,
        formats: options('schema-formats'),
        compatibilities: options('schema-compatibility'),
        types: options('field-types'),
        used: (doc?.usedBy ?? []).map(host.hierarchy.byId).filter((found): found is Item => !!found),
        locked: !!host.hierarchy.readOnlyBy(schemaItem),
        on: {
          setting: (setting, value) => {
            void change(schema => {
              schema.settings[setting] = value;
            });
          },
          text: (at, column, value) => {
            void change(schema => {
              nth(schema.fields, at)[column] = value;
            });
          },
          required: (at, on) => {
            void change(schema => {
              nth(schema.fields, at)[2] = on;
            });
          },
          remove: at => {
            void change(schema => {
              schema.fields.splice(at, 1);
            }).then(() => {
              host.shell.redraw();
            });
          },
          add: () => void add('string'),
          open: host.shell.openNow,
          mark: (field, maps) => {
            field.classList.toggle('badmap', !mappingExists(host, maps));
            field.title = mapTitle(host, maps);
          },
        },
      }),
    );
  };

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'form'] as const;

/* its text is the JSON Schema it stands for, which it shows itself */
export const ownText = true;

/* the texts of a field, by their column: its name, its type, its constraint and what it maps to */
export type TextColumn = 0 | 1 | 3 | 4;

/* what the designer asks for: a field is named by its place */
export interface SchemaActions {
  setting: (setting: keyof SchemaSettings, value: string) => void;
  text: (at: number, column: TextColumn, value: string) => void;
  required: (at: number, on: boolean) => void;
  remove: (at: number) => void;
  add: () => void;
  open: (item: Item) => void;
  /* marks the field a mapping is typed in as right or wrong, by what it holds now */
  mark: (field: HTMLInputElement, maps: string) => void;
}

/* a list to choose from: the one that is chosen, where a value the list lacks shows as its first, and what it offers */
export const chosen = (list: readonly string[], value: string): string => (list.includes(value) ? value : nth(list, 0));
