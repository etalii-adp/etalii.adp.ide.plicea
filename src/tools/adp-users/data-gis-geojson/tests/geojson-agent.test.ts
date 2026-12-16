/* What GeoJSON data offers the agent a person set (service/agent/agent.ts; an experiment): its features in words, and
   the functions that add, reshape, describe and take away features. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agent } from '../service/agent/agent';

const run = (doc: ReturnType<typeof agent.read>, name: string, args: Record<string, unknown>) => {
  const one = agent.functions.find(fn => fn.name === name);
  assert.ok(one, name);
  return one.run(doc, args);
};

test('the agent adds a point, a line and an area, sets their properties, reshapes and takes one away', () => {
  const start = agent.read('');
  let doc = run(start, 'add_feature', { kind: 'point', places: [5.056, 52.1105], name: 'Lage Weide' }).document!;
  assert.deepEqual(start.features, [], 'the document it was given stays as it was');
  doc = run(doc, 'add_feature', { kind: 'line', places: [5, 52, 5.1, 52.1], name: 'Feeder 7' }).document!;
  const area = run(doc, 'add_feature', { kind: 'area', places: [5, 52, 5.2, 52, 5.1, 52.2], name: 'North' });
  doc = area.document!;
  /* a new feature is given a ShortGuid, as every id (src/core/platform/ids.ts) */
  const [f1, f2, f3] = doc.features.map(feature => String(feature.id));
  assert.ok(
    [f1, f2, f3].every(id => /^[0-9a-z]{25}$/.test(id!)),
    [f1, f2, f3].join(),
  );
  assert.equal(area.said, `Added "North" (id ${f3}).`);
  /* an area is closed as GeoJSON has it */
  const ring = doc.features[2]!.geometry.coordinates as number[][][];
  assert.deepEqual(ring[0]!.at(-1), [5, 52]);
  doc = run(doc, 'set_property', { features: [f1, f2], property: 'voltage', value: '150' }).document!;
  doc = run(doc, 'set_property', { features: [f1], property: 'code', value: '007', as: 'text' }).document!;
  doc = run(doc, 'reshape_feature', { feature: f1, places: [5.06, 52.11] }).document!;
  const described = agent.describe(doc);
  assert.ok(described.includes(`- "Lage Weide" (id ${f1}), point at 5.06 52.11; voltage: 150, code: "007"`), described);
  assert.ok(described.includes(`- "Feeder 7" (id ${f2}), line of 2 places: 5 52, 5.1 52.1; voltage: 150`), described);
  assert.ok(described.includes(`- "North" (id ${f3}), area of 3 places: 5 52, 5.2 52, 5.1 52.2`), described);
  doc = run(doc, 'remove_features', { features: [f2] }).document!;
  assert.deepEqual(
    doc.features.map(feature => feature.id),
    [f1, f3],
  );
  assert.deepEqual(agent.read(agent.write(doc)), doc);
  assert.throws(() => run(doc, 'add_feature', { kind: 'line', places: [5, 52], name: 'x' }), /two different places/);
  assert.throws(() => run(doc, 'add_feature', { kind: 'point', places: [500, 52], name: 'x' }), /is not a place/);
  assert.throws(() => run(doc, 'set_property', { features: ['f9'], property: 'x', value: '1' }), /no feature f9/);
});

test('the agent imports many features as one change: ids and properties along, a feature that cannot be added refused alone', () => {
  const start = agent.read('');
  const done = run(start, 'import_features', {
    features: [
      {
        kind: 'point',
        places: [5.11, 52.09],
        name: 'Utrecht',
        id: 'ut',
        properties: [
          { name: 'homes', value: '120' },
          { name: 'code', value: '007', as: 'text' },
        ],
      },
      { kind: 'line', places: [5, 52, 6, 53], name: 'Pair' },
      { kind: 'area', places: [5, 52, 5.2, 52, 5.1, 52.2], holes: [[5.1, 52.05, 5.12, 52.05, 5.11, 52.07]] },
      { kind: 'point', places: [500, 52] },
      { kind: 'line', places: [5, 52, 6, 52], holes: [[1, 1, 2, 2, 3, 3]] },
    ],
  });
  assert.deepEqual(start.features, [], 'the document it was given stays as it was');
  const doc = done.document!;
  assert.deepEqual(
    doc.features.map(one => [one.geometry.type, one.properties.name]),
    [
      ['Point', 'Utrecht'],
      ['LineString', 'Pair'],
      ['Polygon', 'New area'],
    ],
  );
  /* an id that is given is kept; the others are new ShortGuids */
  assert.equal(doc.features[0]!.id, 'ut');
  assert.ok(doc.features.slice(1).every(one => /^[0-9a-z]{25}$/.test(String(one.id))));
  assert.deepEqual(doc.features[0]!.properties, { name: 'Utrecht', homes: 120, code: '007' });
  const rings = doc.features[2]!.geometry.coordinates as number[][][];
  assert.equal(rings.length, 2, 'an area keeps its hole');
  assert.deepEqual(rings[1]!.at(-1), [5.1, 52.05], 'a hole is closed');
  assert.match(done.said, /^Imported 3 features\./);
  assert.match(done.said, /4: 500 52 is not a place/);
  assert.match(done.said, /5: a line has no holes/);
  /* a feature that has an id the data has already is given another */
  const again = run(doc, 'import_features', { features: [{ kind: 'point', places: [1, 1], id: 'ut' }] });
  assert.notEqual(again.document!.features.at(-1)!.id, 'ut');
});
