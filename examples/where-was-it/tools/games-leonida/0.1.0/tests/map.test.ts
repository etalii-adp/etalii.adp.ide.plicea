/* What Leonida Scout works out of a map: the ground from its heights, what is seen from where, the way a route goes,
   and what a question finds. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDocument, isToolDocument, type ToolDocument } from '../document';
import { form } from '../disk/disk';
import { answerTo, askedOf, hintsFor } from '../model/ask';
import { addHeight, addPlace, addRoute, keepQuestion, moveBy, remove, setPlace, stopsOf, whole } from '../model/edits';
import { findingsOf, readsDocument } from '../model/findings';
import { groundFor, heightAt, isDry } from '../model/ground';
import { sightFrom } from '../model/sight';
import { cellOf } from '../model/ground';
import { sketch } from '../model/sketch';
import { tripOf } from '../model/travel';
import { agent } from '../service/agent/agent';

/* a map as somebody fills it in: a mountain in the north, a tower at the coast, a pier on an island and a house at the lake */
function filled(): ToolDocument {
  const doc = sketch();
  addHeight(doc, [400, 170], 620, 'sketch');
  addHeight(doc, [300, 230], 330, 'sketch');
  addHeight(doc, [480, 640], 35, 'sketch');
  addPlace(doc, { name: 'The lighthouse', kind: 'landmark', at: [918, 760], sure: 'seen', tall: 40 });
  addPlace(doc, { name: 'Old pier', kind: 'water', at: [640, 1040], sure: 'seen' });
  addPlace(doc, { name: 'Lake house', kind: 'home', at: [600, 620], sure: 'heard', by: 'Mila' });
  addPlace(doc, { name: 'Café "Été"', kind: 'shop', at: [800, 720], sure: 'seen', stars: 4, when: 'night' });
  return doc;
}
const named = (doc: ToolDocument, name: string): string => doc.places.find(one => one.name === name)?.id ?? '';

test('the sketch a map starts with has land, six parts and nothing else', () => {
  const doc = sketch();
  assert.equal(doc.regions.length, 6);
  assert.equal(doc.places.length + doc.heights.length + doc.routes.length, 0);
  assert.deepEqual(findingsOf(doc), []);
  assert.ok(new Set([...doc.land, ...doc.regions].map(one => one.id)).size === doc.land.length + 6);
});
test('a height lifts the ground around it and leaves the far ground flat', () => {
  const ground = groundFor(filled());
  assert.ok(Math.abs(heightAt(ground, [400, 170]) - 620) < 15);
  assert.ok(heightAt(ground, [430, 200]) > 300);
  assert.ok(heightAt(ground, [800, 800]) < 10);
  assert.equal(heightAt(ground, [20, 20]), 0);
  assert.ok(isDry(ground, [500, 300]) && !isDry(ground, [620, 520]));
});
test('a mountain hides what is behind it', () => {
  const doc = filled();
  const ground = groundFor(doc);
  const sight = sightFrom(ground, [918, 760], 42);
  assert.equal(sight[cellOf([860, 800])], 1);
  /* the far slope of the mountain, seen from the coast in the south-east */
  assert.equal(sight[cellOf([330, 120])], 0);
});
test('a boat never goes over land, and a car goes round the water', () => {
  const doc = filled();
  const ground = groundFor(doc);
  const boat = addRoute(doc, [named(doc, 'The lighthouse'), named(doc, 'Old pier')], 'boat');
  const trip = tripOf(ground, 'boat', stopsOf(doc, boat));
  assert.equal(trip.gap, undefined);
  assert.ok(trip.points.length > 10);
  assert.deepEqual(
    trip.points.filter(point => isDry(ground, point)),
    [],
  );
  /* there is no way by boat to a house at a lake */
  const lake = addRoute(doc, [named(doc, 'Old pier'), named(doc, 'Lake house')], 'boat', 'To the lake');
  assert.match(findingsOf(doc).join(' '), /"To the lake" cannot go by boat/);
  remove(doc, [lake.id]);
  const air = tripOf(ground, 'air', stopsOf(doc, boat));
  assert.ok(air.km < trip.km);
});
test('a question finds places, and where on the ground its clues are true', () => {
  const doc = filled();
  assert.deepEqual(
    answerTo('pier', doc).places.map(one => one.name),
    ['Old pier'],
  );
  assert.deepEqual(
    answerTo('kind:shop when:night stars>3', doc).places.map(one => one.name),
    ['Café "Été"'],
  );
  assert.deepEqual(
    answerTo('ete', doc).places.map(one => one.name),
    ['Café "Été"'],
  );
  assert.deepEqual(
    answerTo('by:mila', doc).places.map(one => one.name),
    ['Lake house'],
  );
  assert.deepEqual(
    answerTo('-sure:seen', doc).places.map(one => one.name),
    ['Lake house'],
  );
  assert.equal(answerTo('', doc).places.length, 4);
  const high = answerTo('height>200', doc);
  const seen = answerTo('height>200 sees:"The lighthouse"', doc);
  assert.ok(high.land > 0 && seen.land > 0 && seen.land < high.land);
  assert.ok(seen.heart && heightAt(groundFor(doc), seen.heart) > 200);
});
test('a question that cannot be asked says why', () => {
  const doc = filled();
  assert.match(askedOf('kind:dragon', doc).faults.join(), /no kind/);
  assert.match(askedOf('sees:Atlantis', doc).faults.join(), /no place called "Atlantis"/);
  assert.match(askedOf('height>high', doc).faults.join(), /needs a number/);
  keepQuestion(doc, 'near:Atlantis<2', 'Lost');
  assert.match(findingsOf(doc).join(), /The question "Lost" cannot be asked/);
});
test('clues are offered while a question is typed', () => {
  const doc = filled();
  assert.ok(hintsFor('he', doc).some(one => one.word === 'height>'));
  assert.deepEqual(
    hintsFor('sees:li', doc).map(one => one.ask),
    ['sees:"The lighthouse"'],
  );
  assert.deepEqual(
    hintsFor('kind:wild', doc).map(one => one.word),
    ['wildlife'],
  );
});
test('places are changed, moved and removed, and a route forgets a place that is gone', () => {
  const doc = filled();
  const again = addPlace(doc, { name: 'Old pier', kind: 'water', at: [5000, -3] });
  assert.equal(again.name, 'Old pier 2');
  assert.deepEqual(again.at, [1000, 0]);
  setPlace(doc, again.id, { note: 'Fish', stars: 3 });
  setPlace(doc, again.id, { note: undefined });
  assert.equal(again.note, undefined);
  assert.equal(again.stars, 3);
  moveBy(doc, [again.id], -100, 50);
  assert.deepEqual(again.at, [900, 50]);
  const route = addRoute(doc, [named(doc, 'The lighthouse'), again.id, named(doc, 'Lake house')], 'air');
  remove(doc, [again.id]);
  assert.equal(route.id, doc.routes[0]?.id);
  assert.equal(doc.routes[0]?.stops.length, 2);
});
test('a map is written to its file and read back the same', () => {
  const doc = filled();
  const text = form.text.write(doc, '');
  assert.ok(isToolDocument(form.text.read(text)));
  assert.deepEqual(whole(form.text.read(text) as ToolDocument), doc);
  assert.equal(readsDocument(form.text.read(text)), undefined);
  assert.notEqual(readsDocument({ places: [{ id: 'a', name: 'A', kind: 'shop', at: [1], sure: 'seen' }] }), undefined);
  assert.deepEqual(whole(emptyDocument()).places, []);
});
test('the agent reads the map and does what a person does', () => {
  const doc = filled();
  const run = (name: string, args: Record<string, unknown>): { document?: ToolDocument; said: string } => {
    const found = agent.functions.find(one => one.name === name);
    assert.ok(found, name);
    return found.run(doc, args) as { document?: ToolDocument; said: string };
  };
  assert.match(agent.describe(doc), /"The lighthouse" \(id \w{25}\): landmark at \[918, 760\] in Vice City/);
  const added = run('add_places', {
    places: [
      { name: 'Flamingos', kind: 'wildlife', x: 540, y: 860, sure: 'heard', when: 'night' },
      { name: 'Nowhere', kind: 'dragon', x: 1, y: 1, sure: 'seen' },
    ],
  });
  assert.match(added.said, /Put 1 places on the map/);
  assert.equal(added.document?.places.at(-1)?.sure, 'heard');
  assert.equal(doc.places.length, 4);
  assert.match(run('ask', { question: 'height>200 sees:"The lighthouse"' }).said, /square kilometers/);
  assert.throws(() => run('ask', { question: 'kind:dragon' }), /no kind/);
  assert.match(run('look_from', { place: 'The lighthouse' }).said, /other places can be seen/);
  const routed = run('add_route', { places: ['The lighthouse', 'Old pier'], by: 'boat' });
  assert.equal(routed.document?.routes.length, 1);
  assert.throws(() => run('add_route', { places: ['Old pier'], by: 'boat' }), /two places/);
  assert.equal(run('remove', { what: 'Old pier' }).document?.places.length, 3);
});
