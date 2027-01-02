/* A target audience personas diagram as a collaboration shares it (service/collaborate/objects.ts): each part and each
   text one of its own, and made again of them without what lost what it is about. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newExampleFile } from '../disk/starter';
import { addEntry } from '../format/entries';
import { moveBy } from '../format/operations';
import { docOf, isPersonas, partsOf } from '../service/collaborate/objects';
import { nth } from '../../../../../core/platform/present';

const lines = (doc: ReturnType<typeof newExampleFile>): string[] => partsOf(doc).map(part => JSON.stringify(part));

test('a diagram is shared as its parts and made again of them, and a change changes one', () => {
  const doc = newExampleFile();
  assert.ok(isPersonas(doc));
  assert.deepEqual(docOf(partsOf(doc)), doc);
  const before = new Set(lines(doc));
  moveBy(doc, 'p.1', 10, 0);
  assert.equal(lines(doc).filter(line => !before.has(line)).length, 1, 'a persona that is moved changes one part');
  addEntry(doc, 'persona', 'Fears');
  nth(doc.texts, 0).text = 'Something else.';
  assert.equal(lines(doc).filter(line => !before.has(line)).length, 3, 'an entry or a text changes more than its own');
});

test('what another person took away takes what is about it along', () => {
  const doc = newExampleFile();
  const [gone, entry] = [nth(doc.personas, 0).id, nth(doc.aspects, 0).id];
  const left = docOf(partsOf(doc).filter(part => part.key !== gone && part.key !== entry));
  assert.equal(left.opinions.length, doc.opinions.length - 1);
  assert.ok(left.texts.every(one => one.of !== gone && one.aspect !== entry && one.of !== nth(doc.opinions, 0).id));
});

test('a part that is none of the diagram is refused', () => {
  const doc = newExampleFile();
  for (const wrong of [
    { ...doc, topics: [{ ...nth(doc.topics, 0), x: '0' }] },
    { ...doc, personas: [{ ...nth(doc.personas, 0), color: 'pink' }] },
    { ...doc, aspects: [{ ...nth(doc.aspects, 0), of: 'everybody' }] },
    { ...doc, texts: undefined },
  ]) {
    assert.ok(!isPersonas(wrong), JSON.stringify(wrong).slice(0, 80));
  }
});
