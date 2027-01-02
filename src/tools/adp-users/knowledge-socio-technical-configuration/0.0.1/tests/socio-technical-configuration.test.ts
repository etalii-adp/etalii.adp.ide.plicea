/* What a socio-technical configuration works out and how it is changed (format/): what two topics share, the bridges
   between their wheels, what is found wrong, and where its wheels stand (client/layout.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bandsOf, bridgeLine, hitAt, laidOut } from '../client/layout';
import { stays } from '../client/looking';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { findingsOf } from '../format/findings';
import {
  addElement,
  addRing,
  addSegment,
  addTopic,
  arrange,
  markAlike,
  merge,
  removeElements,
  rename,
  setTopic,
  share,
} from '../format/operations';
import { alikeTo, bridgesOf, placesOf, sharedBy } from '../format/parts';
import { nth } from '../../../../../core/platform/present';

const NONE = new Set<string>();

test('what two topics share is counted from the elements, and is the bridge between their wheels', () => {
  const doc = newExampleFile();
  const [a, b] = [nth(doc.topics, 0), nth(doc.topics, 1)];
  const shared = sharedBy(doc, a.id, b.id);
  assert.ok(shared.length > 0);
  assert.deepEqual(bridgesOf(doc), [{ a: 0, b: 1, elements: shared }]);
  const alone = doc.elements.findIndex(one => one.topics.length === 1);
  share(doc, alone, nth(doc.elements, alone).topics[0] === a.id ? b.id : a.id);
  assert.equal(sharedBy(doc, a.id, b.id).length, shared.length + 1);
  share(doc, alone, b.id, false);
  share(doc, alone, a.id, false);
  assert.equal(nth(doc.elements, alone).topics.length, 1, 'an element keeps its last topic');
});

test('a configuration is built from nothing: a topic, an element where it belongs, and a second topic that shares it', () => {
  const doc = newEmptyFile();
  assert.equal(addTopic(doc, 'Heat pump'), 't.0');
  const place = nth(placesOf(doc), 1).id;
  const made = addElement(doc, { name: 'Installers', in: place, topics: [nth(doc.topics, 0).id] });
  assert.equal(made, 'e.0');
  addTopic(doc, 'Induction cooking');
  assert.notEqual(nth(doc.topics, 1).color, nth(doc.topics, 0).color, 'a new topic takes a color that is free');
  share(doc, 0, nth(doc.topics, 1).id);
  assert.equal(bridgesOf(doc).length, 1);
  assert.deepEqual(findingsOf(doc), []);
  rename(doc, 'e.0', 'Enough installers');
  assert.equal(nth(doc.elements, 0).name, 'Enough installers');
  removeElements(doc, ['t.1']);
  assert.deepEqual(nth(doc.elements, 0).topics, [nth(doc.topics, 0).id], 'a topic that goes is named no more');
  removeElements(doc, ['t.0']);
  assert.equal(doc.elements.length, 0, 'an element of no topic goes with its last topic');
});

test('rings and segments are added and taken away, and their elements go with them', () => {
  const doc = newExampleFile();
  const rings = doc.rings.length;
  addRing(doc, 'Ownership');
  addSegment(doc, rings, 'Who owns it');
  addSegment(doc, rings, 'Who may use it');
  const segment = nth(doc.segments, doc.segments.length - 1);
  addElement(doc, { name: 'A shared roof', in: segment.id, topics: [nth(doc.topics, 0).id] });
  assert.deepEqual(findingsOf(doc), []);
  const elements = doc.elements.length;
  removeElements(doc, [`r.${rings}`]);
  assert.equal(doc.rings.length, rings);
  assert.equal(doc.elements.length, elements - 1);
  assert.ok(!doc.segments.some(one => one.id === segment.id));
});

test('two elements are said to look alike, and are merged into one that every topic of both rests on', () => {
  const doc = newExampleFile();
  const [a, b] = [nth(doc.elements, 0), nth(doc.elements, 1)];
  doc.alike = [];
  markAlike(doc, 0, 1, 'Both are about the cable');
  assert.deepEqual(alikeTo(doc, a.id), [b.id]);
  markAlike(doc, 0, 1, 'Another reason');
  assert.equal(doc.alike.length, 1, 'a pair is said once');
  const topics = new Set([...a.topics, ...b.topics]);
  const count = doc.elements.length;
  merge(doc, 0, 1);
  assert.equal(doc.elements.length, count - 1);
  assert.deepEqual(new Set(nth(doc.elements, 0).topics), topics);
  assert.equal(doc.alike.length, 0, 'what was one of a pair and is gone is no pair');
});

test('what is wrong is found: a part named that is not there, an element in a ring that is cut, an id twice', () => {
  const doc = newExampleFile();
  assert.deepEqual(findingsOf(doc), []);
  nth(doc.elements, 0).topics = ['0000000000000000000000000'];
  nth(doc.elements, 1).in = nth(doc.segments, 0).ring;
  nth(doc.topics, 1).id = nth(doc.topics, 0).id;
  const found = findingsOf(doc).map(one => one.element);
  assert.ok(found.includes('e.0') && found.includes('e.1') && found.some(element => element.startsWith('t.')));
});

test('the wheels stand in a circle until a person puts one elsewhere, and a bridge leads from wheel to wheel', () => {
  const doc = newExampleFile();
  addTopic(doc, 'A third');
  const laid = laidOut(doc, NONE);
  assert.equal(laid.centers.length, 3);
  assert.equal(bandsOf(doc, NONE).length, doc.rings.length);
  assert.equal(
    bandsOf(doc, new Set([nth(doc.rings, 1).id])).length,
    doc.rings.length - 1,
    'a hidden ring is not drawn',
  );
  const middle = nth(laid.centers, 1);
  assert.deepEqual(hitAt(laid, middle), { topic: 1, place: nth(doc.rings, 0).id });
  assert.equal(hitAt(laid, { x: -5, y: -5 }), undefined);
  assert.ok(bridgeLine(laid, 0, 1)?.d.startsWith('M'));
  setTopic(doc, 1, { x: 2000, y: 10 });
  const moved = laidOut(doc, NONE);
  assert.ok(nth(moved.centers, 1).x - nth(moved.centers, 0).x > 1500);
  assert.ok(moved.width > laid.width, 'the plane grows with a wheel that is dragged outward');
  arrange(doc);
  assert.deepEqual(laidOut(doc, NONE).centers, laid.centers);
});

test('a search keeps what has every word, in its name, its note, its place, its state or a topic', () => {
  const doc = newExampleFile();
  const looking = {
    search: '',
    hidden: NONE,
    ghosted: NONE,
    states: new Set<never>(),
    clicked: null,
    panel: { open: false, width: 0, height: 0 },
  };
  const staying = (search: string): number =>
    doc.elements.filter(one => stays(doc, { ...looking, search }, one)).length;
  assert.equal(staying(''), doc.elements.length);
  assert.equal(staying('zzzz'), 0);
  const topic = nth(doc.topics, 0);
  assert.equal(staying(topic.name.toLowerCase()), doc.elements.filter(one => one.topics.includes(topic.id)).length);
  const ghosted = { ...looking, ghosted: new Set([nth(doc.elements, 0).in]) };
  assert.ok(!stays(doc, ghosted, nth(doc.elements, 0)));
});
