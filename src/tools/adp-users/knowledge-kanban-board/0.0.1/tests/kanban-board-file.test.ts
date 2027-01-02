/* The file of a Kanban board (project-format.md, section 19.9): YAML that reads back as it was; what is wrong in it is
   found by the service; its parts as Link lists them; and the parts a collaboration shares it in. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { reads } from '../client/reads';
import { form } from '../disk/disk';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { addItem, moveItems } from '../format/operations';
import { checks } from '../service/checks/checks';
import { docOf, isBoard, partsOf } from '../service/collaborate/objects';
import { items } from '../service/items/items';
import { nth } from '../../../../../core/platform/present';

const found = (text: string) => checks({ text, document: form.text.read(text) });
const ATLAS = 'examples/atlas-platform/documentation/smarter-meter-readings.adp';
const OTHER = '1kfa0c9s8x7d6e5r4t3y2u1i0';

test('a board is written as YAML and read back as it was, and its page reads what a new one starts with', () => {
  for (const doc of [newExampleFile(), newEmptyFile()]) {
    assert.deepEqual(form.text.read(form.text.write(doc)), doc);
    assert.equal(reads(doc), undefined);
  }
  assert.ok(reads({ ...newEmptyFile(), lanes: undefined }), 'a list that is not there is read');
  const doc = newExampleFile();
  Object.assign(nth(doc.columns, 0), { color: 'pink' });
  assert.ok(reads(doc), 'a color that is none is read');
});

test('the service finds what is in a place that is not there and a column that is too full, and nothing in Atlas', async () => {
  const text = readFileSync(ATLAS, 'utf8');
  assert.deepEqual(await found(text), []);
  const doc = newExampleFile();
  Object.assign(nth(doc.items, 0), { column: OTHER, lane: OTHER });
  Object.assign(nth(doc.columns, 1), { limit: 1 });
  addItem(doc, {}, { column: nth(doc.columns, 1).id });
  const wrong = await found(form.text.write(doc));
  assert.equal(wrong.length, 3, wrong.join('\n'));
  assert.ok(wrong.some(one => one.includes('1 at most is agreed')));
});

test('items, columns and swimlanes are listed to link, and a new id is taken in everything that names it', () => {
  const doc = items.read(readFileSync(ATLAS, 'utf8'));
  assert.equal(items.items(doc).length, doc.items.length + doc.columns.length + doc.lanes.length);
  for (const part of [nth(doc.items, 0), nth(doc.columns, 0), nth(doc.lanes, 0)]) {
    const updated = items.update(doc, { key: part.id, newId: OTHER, name: 'Changed' });
    assert.ok(updated);
    const text = items.write(updated);
    assert.ok(!text.includes(part.id), 'the old id is left somewhere');
    assert.ok(text.includes('Changed'));
  }
});

test('a board is shared as its parts and made again of them, and a card that is moved changes one', () => {
  const doc = newExampleFile();
  assert.ok(isBoard(doc));
  assert.deepEqual(docOf(partsOf(doc)), doc);
  const before = new Set(partsOf(doc).map(part => JSON.stringify(part)));
  moveItems(doc, [nth(doc.items, 1).id], { column: nth(doc.columns, 2).id });
  assert.equal(partsOf(doc).filter(part => !before.has(JSON.stringify(part))).length, 1);
  for (const wrong of [
    { ...doc, items: [{ ...nth(doc.items, 0), tags: 'start' }] },
    { ...doc, columns: [{ ...nth(doc.columns, 0), limit: -1 }] },
    { ...doc, lanes: undefined },
  ]) {
    assert.ok(!isBoard(wrong), JSON.stringify(wrong).slice(0, 80));
  }
});
