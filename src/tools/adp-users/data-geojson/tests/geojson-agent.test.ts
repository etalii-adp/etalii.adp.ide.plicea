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
  assert.equal(area.said, 'Added "North" (id f3).');
  doc = area.document!;
  /* an area is closed as GeoJSON has it */
  const ring = doc.features[2]!.geometry.coordinates as number[][][];
  assert.deepEqual(ring[0]!.at(-1), [5, 52]);
  doc = run(doc, 'set_property', { features: ['f1', 'f2'], property: 'voltage', value: '150' }).document!;
  doc = run(doc, 'set_property', { features: ['f1'], property: 'code', value: '007', as: 'text' }).document!;
  doc = run(doc, 'reshape_feature', { feature: 'f1', places: [5.06, 52.11] }).document!;
  const described = agent.describe(doc);
  assert.match(described, /- "Lage Weide" \(id f1\), point at 5\.06 52\.11; voltage: 150, code: "007"/);
  assert.match(described, /- "Feeder 7" \(id f2\), line of 2 places: 5 52, 5\.1 52\.1; voltage: 150/);
  assert.match(described, /- "North" \(id f3\), area of 3 places: 5 52, 5\.2 52, 5\.1 52\.2/);
  doc = run(doc, 'remove_features', { features: ['f2'] }).document!;
  assert.deepEqual(
    doc.features.map(feature => feature.id),
    ['f1', 'f3'],
  );
  assert.deepEqual(agent.read(agent.write(doc)), doc);
  assert.throws(() => run(doc, 'add_feature', { kind: 'line', places: [5, 52], name: 'x' }), /two different places/);
  assert.throws(() => run(doc, 'add_feature', { kind: 'point', places: [500, 52], name: 'x' }), /is not a place/);
  assert.throws(() => run(doc, 'set_property', { features: ['f9'], property: 'x', value: '1' }), /no feature f9/);
});
