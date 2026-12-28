/* What is found wrong in the file of a data schema. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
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
