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
import { toSketch } from '../model/base';
import { based, baseFrom, frameOf } from '../model/based';
import { driveBetween, SPEEDS } from '../model/roads';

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

/* a small base map as a map of others gives it: a square island of two kilometers with a lake, two roads that cross, a
   lane that leads nowhere, two towns, a peak and a building, in the meters of the game */
const GEO = {
  attribution: '© Somebody',
  features: [
    {
      properties: { natural: 'coastline' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [0, 0],
          [2000, 0],
          [2000, 2000],
          [0, 2000],
          [0, 0],
        ],
      },
    },
    {
      properties: { natural: 'water' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [1200, 1200],
            [1900, 1200],
            [1900, 1900],
            [1200, 1900],
            [1200, 1200],
          ],
        ],
      },
    },
    {
      properties: { highway: 'motorway', ref: 'I 1' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [100, 1000],
          [1000, 1000],
          [1900, 1000],
        ],
      },
    },
    {
      properties: { highway: 'residential', name: 'Palm St' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [1000, 100],
          [1000, 1000],
        ],
      },
    },
    {
      properties: { highway: 'service' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [300, 300],
          [400, 300],
        ],
      },
    },
    { properties: { place: 'town', name: 'Sandy' }, geometry: { type: 'Point', coordinates: [1000, 500] } },
    { properties: { place: 'town', name: 'Hillside' }, geometry: { type: 'Point', coordinates: [500, 1500] } },
    {
      properties: { natural: 'peak', name: 'Mount Small', ele: '180' },
      geometry: { type: 'Point', coordinates: [400, 1600] },
    },
    {
      properties: { building: 'yes', 'building:levels': '4' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [900, 400],
            [960, 400],
            [960, 460],
            [900, 460],
            [900, 400],
          ],
        ],
      },
    },
  ],
};
const onBase = (): ToolDocument => ({ ...emptyDocument(), wide: 2.5, base: 'island', origin: [-250, 2250] });

test('a base map gives a map its coast, roads, buildings and names, where the game has them', () => {
  const doc = onBase();
  const base = baseFrom(doc, [JSON.stringify(GEO)]);
  assert.ok(base);
  assert.equal(base.credit, '© Somebody');
  assert.deepEqual([base.roads.length, base.blocks.length, base.land.length, base.lakes.length], [3, 1, 1, 1]);
  assert.deepEqual(base.named.map(one => `${one.kind} ${one.name}`).sort(), [
    'peak Mount Small',
    'street I 1',
    'street Palm St',
    'town Hillside',
    'town Sandy',
  ]);
  const full = based(doc, base);
  const ground = groundFor(full);
  const frame = frameOf(doc);
  assert.ok(frame);
  assert.ok(isDry(ground, toSketch(frame, [500, 500])), 'the island is land');
  assert.ok(!isDry(ground, toSketch(frame, [1550, 1550])), 'its lake is water');
  assert.ok(!isDry(ground, toSketch(frame, [-150, 500])), 'and so is the sea');
  assert.ok(heightAt(ground, toSketch(frame, [400, 1600])) > 150, 'the peak of the base map lifts the ground');
  assert.equal(baseFrom(doc, ['no json']), undefined);
  assert.equal(
    baseFrom(emptyDocument(), [JSON.stringify(GEO)]),
    undefined,
    'a map that does not say where it lies has none',
  );
});
test('a map on a base map is written in the meters of the game and read back as it was', () => {
  const doc = onBase();
  const frame = frameOf(doc);
  assert.ok(frame);
  addPlace(doc, { name: 'Bar', kind: 'shop', at: toSketch(frame, [1000, 150]), sure: 'seen' });
  addHeight(doc, toSketch(frame, [600, 600]), 40, 'heard');
  const text = form.text.write(doc);
  assert.match(text, /at: \[1000, 150\]/u);
  assert.match(text, /at: \[600, 600\]/u);
  const back = form.text.read(text) as ToolDocument;
  assert.deepEqual(back.places[0]?.at, doc.places[0]?.at);
  assert.equal(form.text.write(back), text);
  /* a map without a base map keeps its sketch */
  const plain = filled();
  assert.deepEqual((form.text.read(form.text.write(plain)) as ToolDocument).places[0]?.at, [918, 760]);
});
test('a car goes over the roads of the base map, and a lane that leads nowhere is left', () => {
  const doc = onBase();
  const base = baseFrom(doc, [JSON.stringify(GEO)]);
  const frame = frameOf(doc);
  assert.ok(base && frame);
  const ground = groundFor(based(doc, base));
  const trip = tripOf(ground, 'car', [toSketch(frame, [1000, 150]), toSketch(frame, [1850, 1050])], base);
  assert.equal(trip.gap, undefined);
  assert.deepEqual(trip.over, ['I 1', 'Palm St']);
  assert.ok(Math.abs(trip.km - 1.8) < 0.15, `${trip.km} km`);
  /* 900 m of street at 50 km/h and 900 m of highway at 110, from the points of the roads that are nearest */
  assert.ok(Math.abs(trip.minutes - (0.9 / SPEEDS[2] + 0.9 / SPEEDS[0]) * 60) < 0.05, `${trip.minutes} min`);
  const drive = driveBetween(base, frame.unit, toSketch(frame, [320, 320]), toSketch(frame, [1850, 1050]));
  assert.ok(drive && drive.over.includes('I 1'), 'from beside the lane the way goes over the roads that hang together');
  assert.equal(
    tripOf(ground, 'boat', [toSketch(frame, [1300, 1300]), toSketch(frame, [1800, 1800])], base).over,
    undefined,
  );
});
test('a question names a street, a town or a peak of the base map as it names a place', () => {
  const doc = onBase();
  const frame = frameOf(doc);
  assert.ok(frame);
  addPlace(doc, { name: 'Bar', kind: 'shop', at: toSketch(frame, [1040, 300]), sure: 'seen' });
  addPlace(doc, { name: 'Hut', kind: 'home', at: toSketch(frame, [300, 1700]), sure: 'seen' });
  const full = based(doc, baseFrom(doc, [JSON.stringify(GEO)]));
  assert.deepEqual(
    answerTo('near:"Palm St"<0.1', full).places.map(one => one.name),
    ['Bar'],
  );
  assert.deepEqual(
    answerTo('in:Sandy', full).places.map(one => one.name),
    ['Bar'],
  );
  assert.deepEqual(
    answerTo('near:"Mount Small"<0.3', full).places.map(one => one.name),
    ['Hut'],
  );
  assert.deepEqual(
    answerTo('palm', full).named?.map(one => one.name),
    ['Palm St'],
  );
  assert.deepEqual(answerTo('kind:shop', full).named, []);
  assert.match(answerTo('near:Nowhere', full).faults.join(), /no place called "Nowhere"/u);
  assert.ok(hintsFor('near:Pal', full).some(hint => hint.word === 'Palm St'));
  /* the map itself keeps none of it */
  assert.equal(doc.regions.length + doc.heights.length + doc.land.length, 0);
});
test('the agent says and hears places in the meters of the game, and asks about the base map', async () => {
  const doc = onBase();
  const add = agent.functions.find(one => one.name === 'add_places');
  const ask = agent.functions.find(one => one.name === 'ask');
  assert.ok(add && ask?.prepares);
  const { document } = add.run(doc, { places: [{ name: 'Bar', kind: 'shop', x: 1040, y: 300, sure: 'seen' }] });
  assert.ok(document);
  assert.match(form.text.write(document), /at: \[1040, 300\]/u);
  assert.match(agent.describe(document), /shop at \[1040, 300\]/u);
  const prepared = await ask.prepares(
    document,
    {},
    {
      bytes: async () => new TextEncoder().encode(JSON.stringify(GEO)),
      under: async folder => [`${folder}/all.geojson`, `${folder}/readme.md`],
    },
  );
  assert.match(ask.run(document, { question: 'near:"Palm St"<0.1' }, { prepared }).said, /finds 1 of the 1 places/u);
  assert.match(
    ask.run(document, { question: 'sandy' }, { prepared }).said,
    /On the base map: Sandy, a town at \[1000, 500\]/u,
  );
});

test('a base map is laid under a map so that all of it shows, and taken away again', async () => {
  const lay = agent.functions.find(one => one.name === 'set_base');
  assert.ok(lay?.prepares);
  const files = {
    bytes: async () => new TextEncoder().encode(JSON.stringify(GEO)),
    under: async (folder: string) => (folder === 'island' ? ['island/all.geojson'] : []),
  };
  const prepared = await lay.prepares(emptyDocument(), { folder: 'island' }, files);
  const { document } = lay.run(emptyDocument(), { folder: 'island' }, { prepared });
  assert.ok(document?.origin);
  assert.equal(document.base, 'island');
  const frame = frameOf(document);
  assert.ok(frame);
  /* the town and the peak are both on the sketch */
  for (const spot of [toSketch(frame, [1000, 500]), toSketch(frame, [400, 1600])]) {
    assert.ok(spot[0] > 0 && spot[0] < 1000 && spot[1] > 0 && spot[1] < 1430, String(spot));
  }
  assert.throws(() => lay.run(emptyDocument(), { folder: 'nowhere' }, { prepared: [] }), /no folder "nowhere"/u);
  assert.throws(() => lay.run(emptyDocument(), { folder: '../x' }, { prepared: [] }), /without a path/u);
  const none = lay.run(document, {}, { prepared: [] }).document;
  assert.ok(none && none.base === undefined && none.origin === undefined);
});
