/* The file of a values compass (project-format.md, section 19.4): YAML that says what it is and reads back as it was;
   what is wrong in it is found by the service; and its values as Link lists them. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { form } from '../disk/disk';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { reads } from '../client/reads';
import { checks } from '../service/checks/checks';
import { contradictionsOf } from '../format/standing';
import { items } from '../service/items/items';
import { nth } from '../../../../../core/platform/present';

const found = (text: string) => checks({ text, document: form.text.read(text) });
const ATLAS = 'examples/atlas-platform/documentation/what-guides-our-team.adp';

test('a compass is written as YAML and read back as it was, and its page reads what a new one starts with', () => {
  for (const doc of [newExampleFile(), newEmptyFile()]) {
    assert.deepEqual(form.text.read(form.text.write(doc)), doc);
    assert.equal(reads(doc), undefined);
  }
  assert.ok(reads({ ...newEmptyFile(), reflect: 0 }), 'a number out of bounds is read');
  assert.throws(() => items.read('values: []\ncomparisons: []\nscale: "guess"\n'), 'a scale nobody knows is read');
});

test('the service finds a comparison of a value that is not there, and nothing in the example of Atlas', async () => {
  const text = readFileSync(ATLAS, 'utf8');
  assert.deepEqual(await found(text), [], 'answers that contradict each other are not wrong');
  assert.equal(contradictionsOf(items.read(text)).length, 1);
  const from = /from: (\w+)/.exec(text)?.[1] ?? '';
  const wrong = await found(text.replace(`from: ${from}`, 'from: 0000000000000000000000000'));
  assert.ok(wrong.some(one => one.includes('no value with that id')));
});

test('a value is listed to link, and a new id is taken in every comparison', () => {
  const doc = items.read(readFileSync(ATLAS, 'utf8'));
  assert.equal(items.items(doc).length, 7);
  const value = nth(doc.values, 0);
  const updated = items.update(doc, { key: value.id, newId: '1kfa0c9s8x7d6e5r4t3y2u1i0', name: 'Trust' });
  assert.ok(updated);
  assert.ok(!items.write(updated).includes(value.id), 'the old id is left somewhere');
  assert.equal(nth(updated.values, 0).name, 'Trust');
});
