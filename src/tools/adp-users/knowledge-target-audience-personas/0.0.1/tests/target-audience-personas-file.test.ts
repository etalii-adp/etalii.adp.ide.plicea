/* The file of a target audience personas diagram (project-format.md, section 19.7): YAML that reads back as it was; what
   is wrong in it is found by the service; and its parts as Link lists them. */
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
const ATLAS = 'examples/atlas-platform/documentation/who-the-meter-readings-are-for.adp';

test('a diagram is written as YAML and read back as it was, and its page reads what a new one starts with', () => {
  for (const doc of [newExampleFile(), newEmptyFile()]) {
    assert.deepEqual(form.text.read(form.text.write(doc)), doc);
    assert.equal(reads(doc), undefined);
  }
  assert.ok(reads({ ...newEmptyFile(), texts: undefined }), 'a list that is not there is read');
  const doc = newExampleFile();
  Object.assign(nth(doc.aspects, 0), { of: 'everything' });
  assert.ok(reads(doc), 'an entry of no sort is read');
});

test('the service finds what names something that is not there or is there twice, and nothing in Atlas', async () => {
  const text = readFileSync(ATLAS, 'utf8');
  assert.deepEqual(await found(text), []);
  const gone = await found(text.replace(/persona: \w+/, 'persona: 0000000000000000000000000'));
  assert.ok(gone.some(one => one.includes('which is not in this diagram')));
  const doc = newExampleFile();
  doc.opinions.push({ ...nth(doc.opinions, 0), id: '1kfa0c9s8x7d6e5r4t3y2u1i0' });
  doc.aspects.push({ ...nth(doc.aspects, 0), id: '1kfa0c9s8x7d6e5r4t3y2u1i1' });
  const twice = await found(form.text.write(doc));
  assert.equal(twice.length, 2, twice.join('\n'));
  assert.ok(twice.some(one => one.includes('a persona has one on a topic')));
  assert.ok(twice.some(one => one.includes('more than one entry called')));
});

test('topics, personas and opinions are listed to link, and a new id is taken in everything that names it', () => {
  const doc = items.read(readFileSync(ATLAS, 'utf8'));
  assert.equal(items.items(doc).length, doc.topics.length + doc.personas.length + doc.opinions.length);
  const persona = nth(doc.personas, 0);
  const updated = items.update(doc, { key: persona.id, newId: '1kfa0c9s8x7d6e5r4t3y2u1i0', name: 'Changed' });
  assert.ok(updated);
  assert.ok(!items.write(updated).includes(persona.id), 'the old id is left somewhere');
  assert.equal(nth(updated.personas, 0).name, 'Changed');
});
