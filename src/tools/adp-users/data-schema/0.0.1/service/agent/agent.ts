/* What a data schema offers the agent a person set (src/core/platform/service/agent.ts): its settings and fields, and
   the functions that change them, as a person does in the designer and in the Properties. */
import { nth } from '../../../../../../core/platform/present';
import type { AgentForm, AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  copyOf,
  agentFunction as fn,
  namedIn,
  numberArg,
  textArg,
  withMeta,
} from '../../../../../../core/platform/service/agent-kit';
import { form as file } from '../../disk/disk';
import { COMPATIBILITIES, FIELD_TYPES, FORMATS, type SchemaDocument } from '../../document';
import { addField, fieldElement, moveField, removeFields, setField, type FieldChange } from '../../format/operations';

type Args = Readonly<Record<string, unknown>>;
const FIELD = { type: 'string', description: 'The field, by its name.' } as const;
const NAME = { type: 'string', description: 'What the field is called, as meterId.' } as const;
const TYPE = { type: 'string', enum: FIELD_TYPES, description: 'What type of value it holds.' } as const;
const SAID = {
  required: { type: 'boolean', description: 'Whether every record has it.' },
  constraint: {
    type: 'string',
    description: 'What its value is held to, as unique; for an enum its values, as "open | closed"; "" for nothing.',
  },
  maps_to: {
    type: 'string',
    description: 'The attribute of an entity type of an ontology model it holds, as Meter.serialNumber; "" for none.',
  },
  place: { type: 'integer', minimum: 1, description: 'Which field it is, counted from 1.' },
} as const;

const fieldNamed = (doc: SchemaDocument, named: string): number =>
  namedIn(
    doc.fields,
    named,
    'field',
    () => undefined,
    field => field[0],
  );
const text = (args: Args, name: string): string | undefined =>
  args[name] === undefined ? undefined : textArg(args, name, true);
const said = (args: Args): FieldChange => ({
  required: args.required as boolean | undefined,
  constraint: text(args, 'constraint'),
  mapsTo: text(args, 'maps_to'),
});
function free(doc: SchemaDocument, name: string, own = -1): void {
  if (doc.fields.some((field, at) => at !== own && field[0].toLowerCase() === name.toLowerCase())) {
    throw new Error(`There is a field called "${name}" already.`);
  }
}
/* puts a field at the place that is asked for, where one is */
function placed(doc: SchemaDocument, at: number, args: Args): void {
  const place = numberArg(args, 'place', true);
  if (place !== undefined) {
    moveField(doc, at, Math.min(doc.fields.length, Math.max(1, place)) - 1);
  }
}

const functions: ReadonlyArray<AgentFunction<SchemaDocument>> = [
  fn(
    'set_schema',
    'Changes the format, version or compatibility of the schema. What is left out stays as it is.',
    {
      format: { type: 'string', enum: FORMATS, description: 'How its records are written.' },
      version: { type: 'string', description: 'Its version, as 1.2.' },
      compatibility: {
        type: 'string',
        enum: COMPATIBILITIES,
        description: 'Which records of another version can still be read.',
      },
    },
    [],
    (before, args) => {
      const document = copyOf(before);
      const { settings } = document;
      settings.format = textArg(args, 'format', true) || settings.format;
      settings.version = textArg(args, 'version', true) || settings.version;
      settings.compat = textArg(args, 'compatibility', true) || settings.compat;
      return { document, said: 'Changed the schema.', label: 'Change Schema' };
    },
  ),
  fn(
    'add_field',
    'Adds a field, as the last one or at a place.',
    { name: NAME, type: TYPE, ...SAID },
    ['name', 'type'],
    (before, args) => {
      const document = copyOf(before);
      const name = textArg(args, 'name');
      free(document, name);
      const at = addField(document, textArg(args, 'type'), name);
      setField(document, at, said(args));
      placed(document, at, args);
      return { document, said: `Added "${name}".`, label: 'Add Field' };
    },
  ),
  fn(
    'set_field',
    'Changes a field: its name, its type, its place or what is said of it. What is left out stays as it is.',
    { field: FIELD, name: NAME, type: TYPE, ...SAID },
    ['field'],
    (before, args) => {
      const document = copyOf(before);
      const at = fieldNamed(document, textArg(args, 'field'));
      const name = textArg(args, 'name', true);
      if (name) {
        free(document, name, at);
      }
      setField(document, at, { name, type: text(args, 'type'), ...said(args) });
      const now = nth(document.fields, at)[0];
      placed(document, at, args);
      return { document, said: `Changed "${now}".`, label: 'Change Field' };
    },
  ),
  fn('remove_field', 'Removes a field.', { field: FIELD }, ['field'], (before, args) => {
    const document = copyOf(before);
    const at = fieldNamed(document, textArg(args, 'field'));
    const [name] = nth(document.fields, at);
    removeFields(document, [fieldElement(at)]);
    return { document, said: `Removed "${name}".`, label: 'Remove Field' };
  }),
];

export const agent: AgentForm<SchemaDocument> = {
  name: 'dataschema',
  about: 'A data schema says what fields a record has, of what type, and what each maps to in the ontology.',
  read: source => file.text.read(source) as SchemaDocument,
  write: (document, was) => file.text.write(document, was),
  describe: ({ fields, settings }) =>
    [
      `Format ${settings.format}, version ${settings.version}, compatibility ${settings.compat}.`,
      `Fields (${fields.length}):`,
      ...fields.map(
        ([name, type, required, constraint, mapsTo], at) =>
          `${at + 1}. "${name}": ${type}${required ? ', required' : ''}${constraint ? `, ${constraint}` : ''}${mapsTo ? `, maps to ${mapsTo}` : ''}`,
      ),
    ].join('\n'),
  functions: withMeta(functions, {
    set_schema: {
      title: 'Change the settings of a data schema',
      effect: { does: 'changes' },
      examples: [{ version: '2', compatibility: 'Backward' }],
    },
    add_field: {
      title: 'Add a field to a data schema',
      effect: { does: 'adds' },
      examples: [{ name: 'meterId', type: 'string', required: true, maps_to: 'Meter.serialNumber' }],
    },
    set_field: {
      title: 'Change a field of a data schema',
      effect: { does: 'changes' },
      examples: [{ field: 'meterId', constraint: 'unique' }],
    },
    remove_field: { title: 'Remove a field of a data schema', effect: { does: 'removes' } },
  }),
};
