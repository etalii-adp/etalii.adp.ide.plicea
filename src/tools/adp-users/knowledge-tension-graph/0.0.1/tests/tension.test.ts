/* What is worked out from a tension graph (format/tension.ts): the values that follow from others, how far each wish is
   missed, who is left out, and the graph let go; and what a person does to it (format/operations.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TensionDocument } from '../document';
import { findingsOf } from '../format/findings';
import {
  addValue,
  join,
  joinNew,
  keepAttempt,
  placeValue,
  removeElements,
  setAttempt,
  decide,
} from '../format/operations';
import { judged, leftSaid, letGo, moved, settled } from '../format/tension';
import { newExampleFile } from '../disk/starter';
import { laidOut, reach, settingAt } from '../client/layout';
import { followElements } from '../client/follow';
import { nth } from '../../../../../core/platform/present';

const graph = (): TensionDocument => ({
  values: [
    { id: 'price', name: 'Price', low: 'free', high: 'dear', at: 50 },
    { id: 'cars', name: 'Cars', low: 'none', high: 'many', at: 90 },
  ],
  parties: [
    { id: 'shop', name: 'Shops' },
    { id: 'air', name: 'Clean air', need: true },
    { id: 'mute', name: 'Children' },
  ],
  wishes: [
    { id: 'w1', party: 'shop', value: 'price', wants: 20, room: 20, strength: 3 },
    { id: 'w2', party: 'air', value: 'cars', wants: 20, room: 10, strength: 3 },
  ],
  influences: [{ id: 'i1', from: 'price', to: 'cars', effect: -80, certainty: 'likely' }],
  attempts: [],
});

test('a value that follows from another is worked out, whatever its own setting says', () => {
  const doc = graph();
  assert.equal(settled(doc).get('cars'), 50);
  decide(doc, 0, 100);
  assert.equal(settled(doc).get('cars'), 10);
  assert.equal(nth(doc.values, 0).decided, true);
});

test('a party is as satisfied as the wish of it that is furthest from met, and one without a wish says nothing', () => {
  const judge = judged(graph());
  assert.equal(judge.beyond.get('w1'), 10);
  assert.equal(judge.beyond.get('w2'), 20);
  assert.deepEqual(Object.fromEntries(judge.moods), { shop: 'strained', air: 'at odds', mute: 'silent' });
  assert.deepEqual(judge.left, ['shop', 'air']);
  assert.equal(leftSaid(graph(), judge.left), '2 left out');
  assert.equal(leftSaid({ ...graph(), wishes: [] }, []), 'No wishes yet');
});

test('a graph that is let go hears who is worst off, stays within its ends, holds what is held and changes no document', () => {
  const doc = graph();
  const before = structuredClone(doc);
  const moving = letGo(doc);
  for (let i = 0; i < 400; i++) {
    moved(doc, moving, 0.05, i < 40 ? 'price' : undefined);
    if (i === 1) {
      assert.equal(moving.heard, 'air');
    }
    if (i === 39) {
      assert.equal(moving.at.get('price'), 50, 'a held value moves');
    }
    for (const at of moving.at.values()) {
      assert.ok(at >= 0 && at <= 100);
    }
  }
  assert.notEqual(moving.at.get('price'), 50, 'nothing moved');
  assert.deepEqual(doc, before);
});

test('a decision gives way once enough pulls on it for long enough', () => {
  const doc = graph();
  decide(doc, 0, 100);
  const moving = letGo(doc);
  assert.ok(moving.decided.has('price'));
  for (let i = 0; i < 2000 && moving.decided.size; i++) {
    moved(doc, moving, 0.05);
  }
  assert.equal(moving.decided.size, 0);
});

test('a party joined to a value wishes something of it, two values joined influence each other, and two parties do not join', () => {
  const doc = graph();
  assert.equal(join(doc, 'p.2', 'v.0'), 'w.2');
  assert.deepEqual([nth(doc.wishes, 2).party, nth(doc.wishes, 2).value], ['mute', 'price']);
  assert.equal(join(doc, 'v.0', 'p.2'), 'w.2', 'a second wish of the same is the one that is there');
  assert.equal(doc.wishes.length, 3);
  assert.equal(join(doc, 'v.1', 'v.0'), 'i.1');
  assert.equal(join(doc, 'p.0', 'p.1'), '');
  const made = joinNew(doc, 'p.2', 1);
  assert.equal(nth(doc.values, 1).name.length > 0, true);
  assert.equal(made, 'v.1');
  assert.equal(nth(doc.wishes, 3).value, nth(doc.values, 1).id);
});

test('what is taken away takes its wishes, influences and kept settings with it', () => {
  const doc = graph();
  keepAttempt(doc);
  removeElements(doc, ['v.0', 'p.2']);
  assert.deepEqual(
    [doc.values.length, doc.parties.length, doc.wishes.map(one => one.id), doc.influences.length],
    [1, 2, ['w2'], 0],
  );
  assert.ok(nth(doc.attempts, 0).settings.every(one => one.value !== 'price'));
});

test('an attempt keeps how the values are set, and sets them so again', () => {
  const doc = graph();
  const kept = keepAttempt(doc);
  assert.equal(kept, 'a.0');
  decide(doc, 0, 95);
  setAttempt(doc, 0);
  assert.equal(nth(doc.values, 0).at, 50);
});

test('a value takes another place round the wheel, and its element is followed by its id', () => {
  const doc = graph();
  addValue(doc, 'Rules', 1);
  const before = structuredClone(doc);
  assert.equal(placeValue(doc, 0, 2), 'v.2');
  assert.deepEqual(
    doc.values.map(one => one.name),
    ['Rules', 'Cars', 'Price'],
  );
  assert.equal(followElements(before, doc).at('v.0'), 'v.2');
});

test('the wheel draws every name inside its surface, and a place on a spoke reads back as its setting', () => {
  for (const doc of [graph(), newExampleFile(), { ...graph(), values: [] }]) {
    const wheel = laidOut(doc);
    for (const box of [...wheel.values, ...wheel.parties]) {
      assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= wheel.width && box.y + box.height <= wheel.height);
    }
  }
  assert.equal(settingAt(reach(37, 220), 220), 37);
  assert.equal(settingAt(-50, 220), 0);
  assert.equal(settingAt(9999, 220), 100);
});

test('no two names of a wheel lie over each other', () => {
  const doc = graph();
  for (let i = 0; i < 7; i++) {
    addValue(doc, `A value with a longer name ${i}`);
    doc.parties.push({ id: `p${i}`, name: `Party number ${i}` });
    doc.wishes.push({ id: `x${i}`, party: `p${i}`, value: nth(doc.values, i % 3).id, wants: 50, room: 5, strength: 1 });
  }
  const wheel = laidOut(doc);
  const boxes = [...wheel.values, ...wheel.parties];
  boxes.forEach((a, i) => {
    for (const b of boxes.slice(i + 1)) {
      const apart = a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
      assert.ok(apart, `${JSON.stringify(a)} lies over ${JSON.stringify(b)}`);
    }
  });
});

test('what names nothing is found, and a graph that is whole has no findings', () => {
  assert.deepEqual(findingsOf(newExampleFile()), []);
  const doc = graph();
  nth(doc.wishes, 0).party = 'gone';
  nth(doc.influences, 0).to = 'gone';
  assert.equal(findingsOf(doc).length >= 2, true);
});
