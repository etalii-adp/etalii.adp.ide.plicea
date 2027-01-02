/* The file of a socio-technical configuration (project-format.md, section 19.7): YAML that reads back as it was; what is
   wrong in it is found by the service; and its parts as Link lists them. */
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
const ATLAS = 'examples/atlas-platform/documentation/the-electric-home.adp';

test('a configuration is written as YAML and read back as it was, and its page reads what a new one starts with', () => {
  for (const doc of [newExampleFile(), newEmptyFile()]) {
    assert.deepEqual(form.text.read(form.text.write(doc)), doc);
    assert.equal(reads(doc), undefined);
  }
  assert.equal(newEmptyFile().topics.length, 0, 'a new configuration has the rings of the template and no topic');
  assert.ok(newEmptyFile().segments.length > 0);
  const doc = newExampleFile();
  (nth(doc.elements, 0) as { state: string }).state = 'broken';
  assert.ok(reads(doc), 'a state that is none is read');
  assert.ok(reads({ ...newEmptyFile(), alike: undefined }), 'a list that is not there is read');
});

test('the service finds what names a part that is not there, and nothing in the example of Atlas', async () => {
  const text = readFileSync(ATLAS, 'utf8');
  assert.deepEqual(await found(text), []);
  const doc = items.read(text);
  const lost = structuredClone(doc);
  nth(lost.elements, 0).in = '0000000000000000000000000';
  assert.ok((await found(items.write(lost))).length > 0, 'an element in a place that is not there');
  const alone = structuredClone(doc);
  nth(alone.elements, 0).topics = [];
  assert.ok((await found(items.write(alone))).length > 0, 'an element of no topic');
  const cut = structuredClone(doc);
  nth(cut.elements, 0).in = nth(cut.segments, 0).ring;
  assert.ok((await found(items.write(cut))).length > 0, 'an element in a ring that is cut');
});

test('topics, rings, segments and elements are listed to link, and a new id is taken in everything that names it', () => {
  const doc = items.read(readFileSync(ATLAS, 'utf8'));
  assert.equal(
    items.items(doc).length,
    doc.topics.length + doc.rings.length + doc.segments.length + doc.elements.length,
  );
  const topic = nth(doc.topics, 0);
  const updated = items.update(doc, { key: topic.id, newId: '1kfa0c9s8x7d6e5r4t3y2u1i0', name: 'Changed' });
  assert.ok(updated);
  assert.ok(!items.write(updated).includes(topic.id), 'the old id is left somewhere');
  assert.equal(nth(updated.topics, 0).name, 'Changed');
  assert.ok(updated.elements.some(one => one.topics.includes('1kfa0c9s8x7d6e5r4t3y2u1i0')));
});
