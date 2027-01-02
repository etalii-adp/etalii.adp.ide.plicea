/* What is done to a Kanban board (format/operations.ts): where items go, what becomes of them when their column or their
   swimlane is taken away, what the search finds (format/search.ts), and how a card says a description (client/flat.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { KanbanDocument } from '../document';
import { flatOf } from '../client/flat';
import { ticked } from '../client/popup/popup';
import { newEmptyFile } from '../disk/starter';
import { isOver, rowsOf } from '../format/board';
import {
  addColumn,
  addItem,
  addLane,
  moveEntry,
  moveItems,
  removeParts,
  setLimit,
  setSaid,
  setTags,
} from '../format/operations';
import { isSought, marksOf, matches, suggested, toggledMark, withMark } from '../format/search';
import { nth } from '../../../../../core/platform/present';

/* two columns, a swimlane, and three items in the first column of which the last is in the swimlane */
function small() {
  const doc = newEmptyFile();
  const [todo, done] = [addColumn(doc, { name: 'To do' }), addColumn(doc, { name: 'Done' })];
  const lane = addLane(doc, { name: 'Roof' });
  const [a, b, c] = [
    addItem(doc, { title: 'A', tags: ['wood'], assignee: 'Mira Hassan' }),
    addItem(doc, { title: 'B', text: 'Call the **shop**', tags: ['wood', 'paint'] }),
    addItem(doc, { title: 'C' }, { column: todo, lane }),
  ];
  return { doc, todo, done, lane, a, b, c };
}
const titles = (doc: KanbanDocument, column: string): string =>
  doc.items
    .filter(one => one.column === column)
    .map(one => one.title)
    .join('');

test('an item goes before another or last, several keep their order, and a board without a column gets one', () => {
  const { doc, todo, done, a, b, c } = small();
  addItem(doc, { title: 'D' }, { column: todo, before: a });
  assert.equal(titles(doc, todo), 'DABC');
  moveItems(doc, [c, a], { column: done });
  assert.deepEqual([titles(doc, todo), titles(doc, done)], ['DB', 'AC']);
  assert.ok(
    doc.items.every(one => !('lane' in one)),
    'the swimlane is kept of what went to none',
  );
  moveItems(doc, [b], { column: done, before: c });
  assert.equal(titles(doc, done), 'ABC');
  const empty = newEmptyFile();
  addItem(empty);
  assert.equal(nth(empty.items, 0).column, nth(empty.columns, 0).id);
});

test('what is in a column that is taken away goes to the one beside it, and no work is lost', () => {
  const { doc, todo, done, lane } = small();
  removeParts(doc, [todo]);
  assert.equal(titles(doc, done), 'ABC');
  removeParts(doc, [done]);
  assert.deepEqual([doc.columns.length, doc.items.length], [1, 3], 'the last column went with items in it');
  removeParts(doc, [lane]);
  assert.ok(doc.items.every(one => one.lane === undefined));
  removeParts(
    doc,
    [...doc.items, ...doc.columns].map(one => one.id),
  );
  assert.deepEqual(doc, newEmptyFile());
});

test('columns are put in another order, and a limit says when too much is in one', () => {
  const { doc, todo, done } = small();
  moveEntry(doc.columns, done, todo);
  assert.deepEqual(
    doc.columns.map(one => one.name),
    ['Done', 'To do'],
  );
  setLimit(doc, todo, 3);
  assert.ok(!isOver(doc, nth(doc.columns, 1)));
  setLimit(doc, todo, 2);
  assert.ok(isOver(doc, nth(doc.columns, 1)));
  setLimit(doc, todo, 0);
  assert.ok(!('limit' in nth(doc.columns, 1)));
});

test('tags are kept once each and without their sign, and an empty text is not kept', () => {
  const { doc, a } = small();
  setTags(doc, a, [' #wood', 'Wood', '', 'two words']);
  assert.deepEqual(nth(doc.items, 0).tags, ['wood', 'two words']);
  setTags(doc, a, []);
  setSaid(doc, a, 'assignee', ' ');
  assert.ok(!('tags' in nth(doc.items, 0)) && !('assignee' in nth(doc.items, 0)));
});

test('what is in no swimlane has a row of its own only where there is some', () => {
  const { doc, a, b, todo, lane } = small();
  assert.deepEqual(
    rowsOf(doc, doc.items).map(one => [one.lane?.name, one.items.length]),
    [
      ['Roof', 1],
      [undefined, 2],
    ],
  );
  moveItems(doc, [a, b], { column: todo, lane });
  assert.equal(rowsOf(doc, doc.items).length, 1);
});

test('the search finds words, tags and people, and offers the tags that go on with what is typed', () => {
  const { doc } = small();
  const found = (words: string): string =>
    doc.items
      .filter(one => matches(one, words))
      .map(one => one.title)
      .join('');
  assert.deepEqual(['', '#', 'SHOP', '#wood', '#wood #pai', '@hassan', '#wood shop', 'mira'].map(found), [
    'ABC',
    'ABC',
    'B',
    'AB',
    'B',
    'A',
    'B',
    'A',
  ]);
  const marks = marksOf(doc);
  assert.deepEqual(
    marks.map(one => [one.word, one.count]),
    [
      ['#wood', 2],
      ['#paint', 1],
      ['@Mira Hassan', 1],
    ],
  );
  const offered = (words: string): string =>
    suggested(marks, words)
      .map(one => one.word)
      .join(' ');
  assert.deepEqual(['', '#', '@', 'ai', '#wood '].map(offered), [
    '#wood #paint @Mira Hassan',
    '#wood #paint',
    '@Mira Hassan',
    '#paint',
    '#paint @Mira Hassan',
  ]);
  const [wood, , mira] = [nth(marks, 0), nth(marks, 1), nth(marks, 2)];
  assert.equal(withMark('shop #wo', wood), 'shop #wood ');
  assert.equal(found(withMark('', mira)), 'A');
  const both = toggledMark(toggledMark('', wood), mira);
  assert.ok(isSought(both, wood) && isSought(both, mira));
  assert.equal(toggledMark(both, wood), '@Mira Hassan');
});

test('a card says the words of a description in one line, and a step is ticked where it is written', () => {
  const text = '# Roof\n\nCall the **shop**, see [it](https://example.test).\n\n- [ ] Tiles\n- [x] Nails\n';
  assert.equal(flatOf(text), 'Roof · Call the shop, see it. Tiles · Nails');
  assert.equal(flatOf(''), '');
  assert.equal(ticked(text, text.indexOf('- [x]'), false), text.replace('[x]', '[ ]'));
  assert.equal(ticked(text, text.indexOf('- [ ]'), true), text.replace('[ ]', '[x]'));
});
