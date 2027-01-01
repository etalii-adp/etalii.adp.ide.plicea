/* What is found wrong in the file of a data schema, and what changes its fields: a person on the page and the agent. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { present } from '../../../../../core/platform/present';
import { emptySchema, type SchemaDocument } from '../document';
import { addField, fieldsOf, jsonSchema, moveField, removeFields, setField } from '../format/operations';
import { agent } from '../service/agent/agent';
import { checks } from '../service/checks/checks';

const settings = { format: 'JSON Schema', version: '1.0', compat: 'Backward' };
const found = async (document: unknown): Promise<readonly unknown[]> => checks({ text: '', document });

test('a schema whose fields are whole and differ by name has nothing wrong', async () => {
  assert.deepEqual(await found({ fields: [], settings }), []);
  const fields = [
    ['id', 'string', true, 'uuid', 'Meter.id'],
    ['value', 'number', false, '', ''],
  ];
  assert.deepEqual(await found({ fields, settings }), []);
});

test('a field that lacks a part or holds another, two of one name, and settings that lack one are found', async () => {
  assert.deepEqual(await found({ fields: [['id', 'string']], settings }), [
    'fields[0] is not a field: a name, a type, whether it is required, a constraint and what it maps to',
  ]);
  const [first, ...more] = await found({ fields: [['id', 'string', 'yes', '', '']], settings });
  assert.match(String(first), /fields\[0\]\[2\]/);
  assert.deepEqual(more, []);
  const twice = ['id', 'string', true, '', ''];
  assert.deepEqual(await found({ fields: [twice, twice, twice], settings }), [
    'fields has more than one field called "id"',
  ]);
  assert.equal((await found({ fields: [], settings: { format: 'JSON Schema' } })).length, 2);
});

const names = (doc: SchemaDocument): string[] => fieldsOf(doc).map(([, name]) => name);
test('a field is added behind another under a name that is free, changed, moved and taken away', () => {
  const doc = emptySchema();
  addField(doc, 'string', 'meterId');
  addField(doc, 'int');
  addField(doc, 'int', undefined, 0);
  assert.deepEqual(names(doc), ['meterId', 'newField2', 'newField']);
  setField(doc, 0, { required: true, name: ' ', constraint: ' unique ' });
  assert.deepEqual(doc.fields[0], ['meterId', 'string', true, 'unique', '']);
  moveField(doc, 0, 2);
  assert.deepEqual(names(doc), ['newField2', 'newField', 'meterId']);
  removeFields(doc, ['f.0', 'f.1']);
  assert.deepEqual(names(doc), ['meterId']);
});

test('the text of a schema is the JSON Schema it stands for', () => {
  const doc = emptySchema();
  addField(doc, 'datetime', 'readAt');
  setField(doc, addField(doc, 'enum', 'unit'), { required: true, constraint: 'kWh | kW', mapsTo: 'Meter.unit' });
  assert.deepEqual(JSON.parse(jsonSchema('Reading', doc)), {
    title: 'Reading',
    type: 'object',
    required: ['unit'],
    properties: {
      readAt: { type: 'string', format: 'date-time' },
      unit: { type: 'string', enum: ['kWh', 'kW'], 'x-ontology': 'Meter.unit' },
    },
  });
});

test('the agent changes a schema as a person does, and is refused two fields of one name', () => {
  const asked = (doc: SchemaDocument, name: string, args: Record<string, unknown>): SchemaDocument => {
    const one = present(
      agent.functions.find(each => each.name === name),
      name,
    );
    return present(one.run(doc, args, undefined as never).document, name);
  };
  let doc = asked(emptySchema(), 'add_field', { name: 'meterId', type: 'string', required: true });
  doc = asked(doc, 'add_field', { name: 'value', type: 'decimal', place: 1, maps_to: 'Meter.value' });
  assert.deepEqual(names(doc), ['value', 'meterId']);
  doc = asked(doc, 'set_field', { field: 'value', name: 'reading', maps_to: '' });
  assert.deepEqual(doc.fields[0], ['reading', 'decimal', false, '', '']);
  assert.throws(() => asked(doc, 'set_field', { field: 'reading', name: 'MeterID' }), /There is a field called/);
  assert.throws(() => asked(doc, 'add_field', { name: 'reading', type: 'int' }), /There is a field called/);
  doc = asked(doc, 'set_schema', { version: '2' });
  assert.deepEqual(doc.settings, { format: 'JSON', version: '2', compat: 'Backward' });
  assert.deepEqual(names(asked(doc, 'remove_field', { field: 'reading' })), ['meterId']);
});
