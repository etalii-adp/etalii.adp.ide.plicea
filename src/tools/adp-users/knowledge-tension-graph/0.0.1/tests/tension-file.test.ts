/* The file of a tension graph (project-format.md, section 19.2): YAML that reads back as it was, and what is
   wrong in it is found by the service; and its values and parties as Link lists them. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { form } from '../disk/disk';
import { newExampleFile } from '../disk/starter';
import { checks } from '../service/checks/checks';
import { items } from '../service/items/items';
import { nth } from '../../../../../core/platform/present';

const found = (text: string) => checks({ text, document: form.text.read(text) });
const ATLAS = 'examples/atlas-platform/documentation/what-the-meters-may-tell.adp';

test('a graph is written as YAML and read back as it was, in its .adp and in a .tg of before', () => {
  const doc = newExampleFile();
  /* its .adp keeps what it says of itself */
  const says = 'id: 1kfa0c9s8x7d6e5r4t3y2u1i0\nname: "Heating"\nkind: adp/knowledge-tension-graph@0.0.1\n';
  const text = form.text.write(doc, `${says}values: []\n`);
  assert.equal(text.startsWith(`${says}values:\n  - { id: `), true, text);
  assert.deepEqual(form.text.read(text), doc);
  /* a .tg of before holds the document alone, and stays so */
  const before = form.text.write(doc, 'values: []\n');
  assert.match(before, /^values:\n {2}- \{ id: /);
  assert.deepEqual(form.text.read(before), doc);
});

test('the service finds a wish of nobody, and nothing in the example of Atlas', async () => {
  const text = readFileSync(ATLAS, 'utf8');
  assert.deepEqual(await found(text), []);
  const party = /party: (\w+)/.exec(text)?.[1] ?? '';
  const wrong = await found(text.replace(`party: ${party}`, 'party: 0000000000000000000000000'));
  assert.equal(wrong.length > 0, true);
});

test('a value and a party are listed to link, and a new id is taken in every wish, influence and attempt', () => {
  const doc = items.read(readFileSync(ATLAS, 'utf8'));
  const listed = items.items(doc);
  assert.equal(listed.length, 12);
  const value = nth(doc.values, 0);
  const fresh = '1kfa0c9s8x7d6e5r4t3y2u1i0';
  const updated = items.update(doc, { key: value.id, newId: fresh, name: 'Detail' });
  assert.ok(updated);
  assert.ok(!items.write(updated).includes(value.id), 'the old id is left somewhere');
  assert.equal(nth(updated.values, 0).name, 'Detail');
});
