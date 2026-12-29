/* What a values compass works out of its comparisons (format/standing.ts): where each value stands, which two are asked
   next and what contradicts itself; and what an answer does to the document (format/operations.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CompassDocument, CompassVerdict } from '../document';
import {
  addValue,
  join,
  joinNew,
  placeValue,
  removeElements,
  setBecause,
  setReflect,
  startOver,
  weigh,
} from '../format/operations';
import { contradictionSaid, contradictionsOf, pairsOf, progressOf, standingsOf, topOf } from '../format/standing';
import { findingsOf } from '../format/findings';
import { resultOf } from '../format/result';
import { laidOut, middleOf, placeNear } from '../client/layout';
import { nth } from '../../../../../core/platform/present';

/* a compass of values whose ids are their names, and answers as [less, more, by] */
const compass = (
  names: string,
  answers: ReadonlyArray<readonly [string, string, CompassVerdict]> = [],
  scale: CompassDocument['scale'] = 'choice',
): CompassDocument => ({
  scale,
  reflect: 2,
  values: names.split('').map(name => ({ id: name, name })),
  comparisons: answers.map(([from, to, by], at) => ({ id: `c${at}`, from, to, by })),
});
const ranks = (doc: CompassDocument): string =>
  standingsOf(doc)
    .map(one => `${one.id}${one.rank ?? '-'}`)
    .join(' ');

test('a value stands by the share of its points, and what was skipped or not asked counts for nothing', () => {
  const doc = compass('ABC', [
    ['B', 'A', 'more'],
    ['C', 'B', 'more'],
    ['C', 'A', 'skipped'],
  ]);
  assert.deepEqual(
    standingsOf(doc).map(one => [one.id, one.share, one.weighed]),
    [
      ['A', 1, 1],
      ['B', 0.5, 2],
      ['C', 0, 1],
    ],
  );
  assert.equal(ranks(compass('ABC', [['B', 'A', 'equal']])), 'A1 B1 C-', 'what matters as much stands alike');
});

test('nothing has a rank before anything was answered', () => {
  const doc = compass('AB', [['A', 'B', 'skipped']]);
  assert.equal(ranks(doc), 'A- B-');
  assert.deepEqual(topOf(doc), []);
});

test('on the scale of degrees much more counts for more than more', () => {
  const answers = [
    ['C', 'A', 'much'],
    ['D', 'B', 'more'],
  ] as const;
  assert.equal(ranks(compass('ABCD', answers, 'degrees')), 'A1 B2 D3 C4');
  assert.equal(ranks(compass('ABCD', answers)), 'A1 B1 C3 D3', 'and for as much where only the choice is asked');
});

test('every two values are asked once, in an order that stays, and what is skipped is kept apart', () => {
  const doc = compass('ABCDE');
  const pairs = pairsOf(doc);
  assert.equal(new Set(pairs.map(pair => [...pair].sort((a, b) => (a < b ? -1 : 1)).join(''))).size, 10);
  assert.deepEqual(pairsOf(structuredClone(doc)), pairs);
  const [first, second] = [nth(pairs, 0), nth(pairs, 1)];
  weigh(doc, first[0], first[1], 'more');
  weigh(doc, second[0], second[1], 'skipped');
  const { all, answered, open, skipped } = progressOf(doc);
  assert.deepEqual([all, answered, open.length, skipped.length], [10, 1, 8, 1]);
  assert.deepEqual(open, pairs.slice(2));
});

test('answers that go round are one contradiction, said in words, and equal ones alone are none', () => {
  const doc = compass('ABCD', [
    ['B', 'A', 'more'],
    ['C', 'B', 'more'],
    ['A', 'C', 'more'],
    ['D', 'C', 'more'],
  ]);
  const found = contradictionsOf(doc);
  assert.equal(found.length, 1);
  assert.deepEqual(
    [...nth(found, 0).values].sort((a, b) => (a < b ? -1 : 1)),
    ['A', 'B', 'C'],
  );
  assert.match(contradictionSaid(doc, nth(found, 0)), /^\w over \w, \w over \w, yet \w over \w$/);
  weigh(doc, 'C', 'A', 'more');
  assert.deepEqual(contradictionsOf(doc), []);
  const equal = [
    ['B', 'A', 'equal'],
    ['C', 'B', 'equal'],
    ['A', 'C', 'equal'],
  ] as const;
  assert.deepEqual(contradictionsOf(compass('ABC', equal)), []);
  assert.equal(contradictionsOf(compass('ABC', [...equal.slice(0, 2), ['A', 'C', 'more']])).length, 1);
});

test('a contradiction that goes round by way of a shorter one is not told as well', () => {
  const doc = compass('ABCD', [
    ['B', 'A', 'more'],
    ['C', 'B', 'more'],
    ['D', 'C', 'more'],
    ['A', 'D', 'more'],
    ['A', 'C', 'more'],
  ]);
  const found = contradictionsOf(doc).map(one => [...one.values].sort((a, b) => (a < b ? -1 : 1)).join(''));
  assert.deepEqual(
    found.sort((a, b) => (a < b ? -1 : 1)),
    ['ABC'],
  );
});

test('an answer that is given again takes the place of the one before, and its reason goes with another answer', () => {
  const doc = compass('AB');
  weigh(doc, 'A', 'B', 'more');
  setBecause(doc, 0, 'It lasts.');
  const { id } = nth(doc.comparisons, 0);
  assert.deepEqual(findingsOf(doc), []);
  weigh(doc, 'A', 'B', 'more');
  assert.equal(nth(doc.comparisons, 0).because, 'It lasts.');
  weigh(doc, 'B', 'A', 'much');
  assert.deepEqual(doc.comparisons, [{ id, from: 'B', to: 'A', by: 'much' }]);
  assert.equal(weigh(doc, 'A', 'A', 'more'), '');
  assert.equal(weigh(doc, 'A', 'gone', 'more'), '');
});

test('an arrow that is drawn is an answer, and one drawn to the empty compass makes a value there', () => {
  const doc = compass('AB', [['A', 'B', 'much']]);
  assert.equal(join(doc, 'v.0', 'v.1'), 'c.0');
  assert.equal(nth(doc.comparisons, 0).by, 'much', 'one that says so already stays');
  const made = joinNew(doc, 'v.0', 1);
  assert.equal(made, 'v.1');
  assert.deepEqual([doc.values.length, doc.comparisons.length], [3, 2]);
  assert.equal(nth(doc.comparisons, 1).to, nth(doc.values, 1).id);
  removeElements(doc, [made]);
  assert.deepEqual([doc.values.length, doc.comparisons.length], [2, 1]);
});

test('starting over keeps the values and what was written of them, and so does thinking fewer through', () => {
  const doc = compass('AB', [['A', 'B', 'more']]);
  nth(doc.values, 0).lacking = 'None of it';
  setReflect(doc, 0);
  assert.equal(doc.reflect, 1);
  startOver(doc);
  assert.deepEqual([doc.comparisons.length, nth(doc.values, 0).lacking], [0, 'None of it']);
});

test('a common value that is there already is not added twice', () => {
  const doc = compass('AB');
  assert.equal(addValue(doc, ' b '), 'v.1');
  assert.equal(addValue(doc), 'v.2');
  assert.equal(addValue(doc), 'v.3');
  assert.equal(doc.values.length, 4);
});

test('what matters more never stands further out, no two names lie over each other, and a value keeps its side', () => {
  const answers = 'BCDEFGHIJKLMNOP'.split('').map(name => [name, 'A', 'more'] as const);
  const doc = compass('ABCDEFGHIJKLMNOP', answers);
  const laid = laidOut(doc, standingsOf(doc));
  assert.deepEqual(middleOf(nth(laid.values, 0)), laid.middle, 'the first alone stands in the middle');
  laid.values.forEach((one, at) => {
    for (const other of laid.values.slice(at + 1)) {
      const apart =
        one.x + one.width <= other.x ||
        other.x + other.width <= one.x ||
        one.y + one.height <= other.y ||
        other.y + other.height <= one.y;
      assert.ok(apart, 'two names lie over each other');
    }
    if (at) {
      const at0 = middleOf(one);
      assert.equal(placeNear({ x: at0.x - laid.middle.x, y: at0.y - laid.middle.y }, doc.values.length), at);
    }
  });
  placeValue(doc, 3, 0);
  assert.equal(nth(doc.values, 0).id, 'D');
});

test('a value that was thought through has room for its mark beside its name, weighed or not', () => {
  const widths = (doc: CompassDocument): number[] => laidOut(doc, standingsOf(doc)).values.map(one => one.width);
  for (const doc of [compass('AB'), compass('AB', [['A', 'B', 'more']])]) {
    const before = widths(doc);
    nth(doc.values, 0).lacking = 'None of it';
    const after = widths(doc);
    assert.ok(nth(after, 0) >= nth(before, 0) + 12, 'the mark takes the room of the name');
    assert.equal(nth(after, 1), nth(before, 1));
  }
});

test('the ranking as text says what contradicts itself and what was written of a virtue', () => {
  const doc = compass('AB', [['A', 'B', 'more']]);
  nth(doc.values, 1).excess = 'Too\nmuch';
  assert.equal(
    resultOf(doc, 'Mine'),
    '# Mine\n\n1 of 1 comparisons answered.\n\n## Ranking\n\n1. B (100%)\n2. A (0%)\n\n## Virtues\n\n### B\n- Too much of it: Too much',
  );
});
