/* Where the elements of a document went when somebody else changed it (src/core/client/portal/tool/kit/places.ts) and
   what the document area makes of it (ide/tools/tool-parts/followed.ts): what is marked, and what is being named, stays the
   element it was, by its id or by what it says, and a change is made of the document whose elements it was meant for.
   Without it the name somebody typed landed on the element another added in the meantime. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { followIds, followWords, movedMark, placeNow } from '../../src/core/client/portal/tool/kit/places';
import { followMarks, meantFor, placed, type Marks } from '../../src/core/client/portal/ide/tools/tool-parts/followed';

/* a document of elements that are named by their place in it */
interface Listed {
  ids: ReadonlyArray<string | undefined>;
}
const listed = (...ids: Array<string | undefined>): Listed => ({ ids });
const follow = followIds<Listed>(doc => doc.ids.map((id, at) => [`e.${at}`, id] as const));
const before = listed('a', 'b', 'c');
const marksOf = (of: Listed): Marks => ({ picked: 'e.1', shownOf: 'e.1', renaming: 'e.1', of });

test('an element with an id is followed to its place, and is gone where it was taken away', () => {
  const moves = follow(before, listed('new', 'a', 'c'));
  assert.equal(moves.still, false);
  assert.deepEqual(
    ['e.0', 'e.1', 'e.2'].map(element => moves.at(element)),
    ['e.1', undefined, 'e.2'],
  );
});

test('every element is still at its place where one was added after them', () => {
  assert.equal(follow(before, listed('a', 'b', 'c', 'new')).still, true);
});

test('an element that had no id, or got one a moment ago, is where it was, and the document itself stays marked', () => {
  const moves = follow(listed(undefined, 'b'), listed('a', 'b'));
  assert.equal(moves.still, true);
  assert.equal(moves.at('e.0'), 'e.0');
  assert.equal(moves.at('r'), 'r');
});

test('two elements with one id are told apart', () => {
  const moves = follow(listed('a', 'a'), listed('new', 'a', 'a'));
  assert.deepEqual([moves.at('e.0'), moves.at('e.1')], ['e.1', 'e.2']);
});

test('several marked elements go where they went, and what is gone is marked no more', () => {
  assert.equal(movedMark('e.0 e.1 e.2', follow(before, listed('new', 'a', 'c'))), 'e.1 e.2');
  assert.equal(movedMark('', follow(before, before)), '');
});

const followSaid = followWords<Listed>(doc =>
  doc.ids.map((says, at) => [`e.${at}`, says ?? '', says?.startsWith('#') ?? false] as const),
);

test('an element without an id is known by what it says: at its place, elsewhere, or renamed at its place', () => {
  const moved = followSaid(listed('one', 'two'), listed('new', 'one', 'two'));
  assert.deepEqual([moved.at('e.0'), moved.at('e.1'), moved.still], ['e.1', 'e.2', false]);
  const renamed = followSaid(listed('one', 'two'), listed('one', 'other'));
  assert.deepEqual([renamed.at('e.1'), renamed.still], ['e.1', true]);
});

test('an element known by its id is never taken for another at its place', () => {
  const moves = followSaid(listed('#a', '#b'), listed('#b', '#c'));
  assert.deepEqual([moves.at('e.0'), moves.at('e.1')], [undefined, 'e.0']);
});

test('the number of the element a gesture began at is that of the document as it is drawn now', () => {
  assert.equal(placeNow(follow, before, listed('new', 'a', 'b'), 'e.1'), 2);
  assert.equal(placeNow(follow, before, listed('a', 'c'), 'e.1'), -1);
});

test('what is marked and what is being named follow their element when somebody else adds one before it', () => {
  const marks = marksOf(before);
  const now = listed('new', 'a', 'b', 'c');
  followMarks(marks, now, follow);
  assert.deepEqual(marks, { picked: 'e.2', shownOf: 'e.2', renaming: 'e.2', of: now });
});

test('nothing is being named once its element was taken away', () => {
  const marks = marksOf(before);
  followMarks(marks, listed('a', 'c'), follow);
  assert.deepEqual([marks.picked, marks.renaming], ['', '']);
});

test('a tool that does not say how its elements are followed keeps its marks as they are', () => {
  const marks = marksOf(before);
  followMarks(marks, listed('new', 'a', 'b', 'c'), undefined);
  assert.equal(marks.renaming, 'e.1');
});

test('what is clicked is the element that was drawn there, also where the drawing is a moment old', () => {
  assert.equal(placed('e.0', before, listed('new', 'a'), follow), 'e.1');
  assert.equal(placed('e.0', before, before, follow), 'e.0');
});

test('a change is made of the document it was meant for only where the elements went elsewhere since', () => {
  const meant = meantFor<Listed>(before, follow);
  assert.equal(meant(listed('new', 'a', 'b', 'c')), before);
  assert.equal(meant(listed('a', 'b', 'c', 'new')), undefined, 'two quick changes of one value add up');
  assert.equal(meant(before), undefined);
});
