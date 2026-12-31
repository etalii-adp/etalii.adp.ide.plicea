/* What a map view offers the agent a person set (service/agent/agent.ts; an experiment): its layers in words, and the
   functions that add, change, order and take away layers and say where the map opens. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agent } from '../service/agent/agent';
import { loaded } from '../format/filter';
import { present } from '../../../../../core/platform/present';

const run = (doc: ReturnType<typeof agent.read>, name: string, args: Record<string, unknown>) => {
  const one = agent.functions.find(fn => fn.name === name);
  assert.ok(one, name);
  return one.run(doc, args);
};

test('the agent adds layers over the others, filters and orders them, and says where the map opens', async () => {
  await loaded();
  const start = agent.read('{ "layers": [] }');
  let doc = present(
    run(start, 'add_layer', { name: 'Regions', data: 'regions01', labels: true, filled: true }).document,
    "run(start, 'add_layer', { name: 'Regions', data: 'regions...",
  );
  assert.deepEqual(start.layers, [], 'the document it was given stays as it was');
  doc = present(
    run(doc, 'add_layer', {
      name: 'Outages',
      data: 'outages01',
      colour: 'red',
      filter: "status = 'open'",
    }).document,
    "run(doc, 'add_layer', { name: 'Outages', data: 'outages01...",
  );
  assert.deepEqual(
    doc.layers.map(layer => layer.name),
    ['Outages', 'Regions'],
  );
  doc = present(
    run(doc, 'move_layer', { layer: 'regions', place: 1 }).document,
    "run(doc, 'move_layer', { layer: 'regions', place: 1 }).do...",
  );
  doc = present(
    run(doc, 'change_layer', { layer: 'Outages', hidden: true, filter: '' }).document,
    "run(doc, 'change_layer', { layer: 'Outages', hidden: true...",
  );
  doc = present(
    run(doc, 'set_view', { longitude: 5.1, latitude: 52.1, zoom: 12, base: 'topo' }).document,
    "run(doc, 'set_view', { longitude: 5.1, latitude: 52.1, zo...",
  );
  const described = agent.describe(doc);
  assert.match(
    described,
    /^Layers \(2\), the first drawn over the others:\n- "Regions" \(id \w+\): shows the data of item regions01, colour blue, with names, areas filled\n- "Outages" \(id \w+\): shows the data of item outages01, colour red, hidden\n/,
  );
  assert.match(
    described,
    /It opens at longitude 5\.1, latitude 52\.1, zoom 12\.\nIt shows as map, over the base layer topo\.$/,
  );
  assert.deepEqual(agent.read(agent.write(doc)), doc);
  /* a filter the map could not read is refused in the map's own words */
  assert.throws(() => run(doc, 'change_layer', { layer: 'Outages', filter: 'status = ' }), /./);
  assert.throws(() => run(doc, 'remove_layer', { layer: 'Roads' }), /No layer is called "Roads"/);
  assert.throws(() => run(doc, 'set_view', { longitude: 5 }), /go together/);
  /* a map view chooses its own base layer, own tiles among them, and forgets it again to show what the Settings say */
  const base = present(
    agent.functions.find(fn => fn.name === 'set_view'),
    "agent.functions.find(fn => fn.name === 'set_view')",
  ).parameters.properties.base;
  assert.ok(base?.enum?.includes('own') && base.enum.includes('settings') && base.enum.includes('osm'));
  doc = present(run(doc, 'set_view', { base: 'own' }).document, "run(doc, 'set_view', { base: 'own' }).document");
  assert.equal(doc.base, 'own');
  doc = present(
    run(doc, 'set_view', { base: 'settings' }).document,
    "run(doc, 'set_view', { base: 'settings' }).document",
  );
  assert.equal('base' in doc, false);
  assert.match(agent.describe(doc), /over the base layer the Settings choose\.$/);
});
