/* The file of a path dependency graph (project-format.md, section 19.6): YAML that reads back as it was; what is wrong
   in it is found by the service; and its parts as Link lists them. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { reads } from '../client/reads';
import { form } from '../disk/disk';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { checks } from '../service/checks/checks';
import { items } from '../service/items/items';
import { nth } from '../../../../../core/platform/present';

const found = (text: string) => checks({ text, document: form.text.read(text) });
const ATLAS = 'examples/atlas-platform/documentation/how-keyboards-got-their-keys.adp';

test('a graph is written as YAML and read back as it was, and its page reads what a new one starts with', () => {
  for (const doc of [newExampleFile(), newEmptyFile()]) {
    assert.deepEqual(form.text.read(form.text.write(doc)), doc);
    assert.equal(reads(doc), undefined);
  }
  const doc = newExampleFile();
  nth(doc.ways, 0).pull = 101;
  assert.ok(reads(doc), 'a number out of bounds is read');
  assert.ok(reads({ ...newEmptyFile(), gravity: undefined }), 'a list that is not there is read');
});

test('the service finds what names a step that is not there, and nothing in the example of Atlas', async () => {
  const text = readFileSync(ATLAS, 'utf8');
  assert.deepEqual(await found(text), []);
  const gone = await found(text.replace(/from: \w+/, 'from: 0000000000000000000000000'));
  assert.ok(gone.some(one => one.includes('no step with that id')));
  const twice = await found(text.replaceAll('happened: opened', 'happened: taken'));
  assert.ok(twice.length > 0 && twice.every(one => one.includes('said to have become the main path')));
});

test('steps, paths and gravity are listed to link, and a new id is taken in everything that names it', () => {
  const doc = items.read(readFileSync(ATLAS, 'utf8'));
  assert.equal(items.items(doc).length, doc.steps.length + doc.ways.length + doc.gravity.length);
  const step = nth(doc.steps, 1);
  const updated = items.update(doc, { key: step.id, newId: '1kfa0c9s8x7d6e5r4t3y2u1i0', name: 'Changed' });
  assert.ok(updated);
  assert.ok(!items.write(updated).includes(step.id), 'the old id is left somewhere');
  assert.equal(nth(updated.steps, 1).name, 'Changed');
});
