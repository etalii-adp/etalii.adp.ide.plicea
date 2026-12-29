/* The map view: the language a layer is filtered in, and the GeoJSON data and the map views of the example. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keep, loaded, parse } from '../format/filter';
import type { GeoFeature, Position } from '../../../../libraries/library-geo/0.0.1/public';
import { documentsOf, exampleProject } from '../../../../../../test/support/for-tools';
import { nth, present } from '../../../../../core/platform/present';

const point = (id: string, at: Position, properties: GeoFeature['properties'] = {}): GeoFeature => ({
  type: 'Feature',
  id,
  geometry: { type: 'Point', coordinates: at },
  properties: { name: id, ...properties },
});
/* a square of a hundredth of a degree with a hole in its middle, a line that leaves it, and points in and around it */
const square: GeoFeature = {
  type: 'Feature',
  id: 'square',
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [5, 52],
        [5.01, 52],
        [5.01, 52.01],
        [5, 52.01],
        [5, 52],
      ],
      [
        [5.004, 52.004],
        [5.006, 52.004],
        [5.006, 52.006],
        [5.004, 52.006],
        [5.004, 52.004],
      ],
    ],
  },
  properties: { name: 'The Square', kind: 'structure-area' },
};
const line: GeoFeature = {
  type: 'Feature',
  id: 'line',
  geometry: {
    type: 'LineString',
    coordinates: [
      [5.002, 52.002],
      [5.02, 52.002],
    ],
  },
  properties: { name: 'Way out', kind: 'line', lanes: 2 },
};
const features: GeoFeature[] = [
  square,
  line,
  point('inside', [5.002, 52.008], { size: 40, open: true }),
  point('hole', [5.005, 52.005], { size: 12, open: false }),
  point('outside', [5.03, 52.03], { size: 75, open: true }),
  point('Far Away', [5.3, 52.3], { size: 5 }),
];
const named = (name: string): GeoFeature | undefined =>
  features.find(feature => String(feature.properties.name).toLowerCase() === name.toLowerCase());
const kept = (filter: string): string[] => {
  const found = keep(filter, features, named);
  return 'error' in found ? [found.error] : found.features.map(feature => feature.id);
};

test('a filter is read as its grammar says, and what is wrong with one is said with its place', async () => {
  await loaded();
  assert.deepEqual(parse(`size >= 40 and not (name contains "far" or open = false) AND kind <> 'area'`), {
    all: [
      {
        all: [
          { test: 'compare', sign: '>=', left: { field: 'size' }, right: { value: 40 } },
          {
            none: {
              any: [
                { test: 'contains', sign: '', left: { field: 'name' }, right: { value: 'far' } },
                { test: 'compare', sign: '=', left: { field: 'open' }, right: { value: false } },
              ],
            },
          },
        ],
      },
      { test: 'compare', sign: '<>', left: { field: 'kind' }, right: { value: 'area' } },
    ],
  });
  assert.deepEqual(parse(`WITHIN('The Square') or Near("Way out", 2.5)`), {
    any: [{ within: 'The Square' }, { near: 'Way out', km: 2.5 }],
  });
  assert.deepEqual(kept('size >'), ['The filter ends before it is complete.']);
  assert.deepEqual(kept('size >= 40 open'), ['Line 1, column 12: "open" is not expected here.']);
  assert.deepEqual(kept('size ? 3'), ['Line 1, column 6: this is not a sign of the language.']);
  assert.deepEqual(kept("within('Nowhere')"), ['Nothing on the map is called "Nowhere".']);
  assert.deepEqual(kept("within('Way out')"), ['"Way out" is not an area.']);
});

test('a filter keeps the features it holds for, by their properties and by where they are', async () => {
  await loaded();
  assert.deepEqual(
    kept(''),
    features.map(feature => feature.id),
  );
  assert.deepEqual(kept('size >= 40'), ['inside', 'outside']);
  assert.deepEqual(kept('size < 40'), ['hole', 'Far Away']);
  assert.deepEqual(kept('size <= 40 AND open = true'), ['inside']);
  /* what does not say is not what is asked for, so NOT keeps it */
  assert.deepEqual(kept('NOT open = true'), ['square', 'line', 'hole', 'Far Away']);
  assert.deepEqual(kept("name CONTAINS 'SIDE'"), ['inside', 'outside']);
  assert.deepEqual(kept("name STARTS WITH 'far' OR lanes = 2"), ['line', 'Far Away']);
  assert.deepEqual(kept("geometry = 'Point' AND size > 50"), ['outside']);
  assert.deepEqual(kept("id = 'hole'"), ['hole']);
  /* inside the area: not what is in its hole; a line with a place inside it is within it; the area is within itself */
  assert.deepEqual(kept("within('the square')"), ['square', 'line', 'inside']);
  /* the hole is no way from the area it is in at all only when it is inside; it is 200 m from the outline */
  assert.deepEqual(kept("near('The Square', 0.1) AND geometry = 'Point'"), ['inside']);
  assert.deepEqual(kept("near('The Square', 0.3) AND geometry = 'Point'"), ['inside', 'hole']);
  assert.deepEqual(kept("near('The Square', 4) AND geometry = 'Point'"), ['inside', 'hole', 'outside']);
  /* from a point, a line and an area are as far as the nearest place they are drawn through */
  assert.deepEqual(kept("near('outside', 3)"), ['square', 'outside']);
  assert.deepEqual(kept("near('outside', 3.5)"), ['square', 'line', 'inside', 'hole', 'outside']);
});

test('the maps of the example are whole: every layer has its data, and every filter keeps some of it', async () => {
  await loaded();
  /* the GeoJSON data and the map views as the files of the example hold them; a layer names its data by its id */
  interface Layer {
    name: string;
    data?: string;
    filter?: string;
  }
  interface Graph {
    nodes: Array<{ id: string; name: string }>;
    edges: Array<[string, string, string]>;
  }
  const { project, close } = await exampleProject();
  const held = await documentsOf<{ type: string; features: GeoFeature[] }>(project, 'data-gis-geojson');
  const sets = held.byName;
  const maps = (await documentsOf<{ layers: Layer[] }>(project, 'analysis-map')).byName;
  const graph = nth(Object.values((await documentsOf<Graph>(project, 'data-knowledge-graph')).byName), 0);
  /* NATO Vector Graphics data is a layer too where that tool is there (library-geo's sources); its own tests hold it */
  const overlays = (await documentsOf<string>(project, 'data-gis-nvg').catch(() => undefined))?.byId;
  await close();
  assert.ok(Object.keys(sets).length >= 5 && Object.keys(maps).length >= 4, 'the example has fewer maps than it had');
  const all = Object.values(sets).flatMap(set => set.features);
  const called = (name: string): GeoFeature | undefined =>
    all.find(feature => String(feature.properties.name).toLowerCase() === name.toLowerCase());
  /* every feature has an id of its own within its set, a name, and places on the earth */
  for (const [name, set] of Object.entries(sets)) {
    assert.equal(set.type, 'FeatureCollection');
    assert.equal(new Set(set.features.map(feature => feature.id)).size, set.features.length, name);
    for (const feature of set.features) {
      assert.equal(feature.type, 'Feature');
      assert.ok(feature.properties.name, `${name}: ${feature.id} has no name`);
      const { geometry } = feature;
      const places =
        geometry.type === 'Point'
          ? [geometry.coordinates]
          : geometry.type === 'LineString'
            ? geometry.coordinates
            : geometry.coordinates.flat();
      assert.ok(
        places.length > 0 && places.every(([x, y]) => x > 4.9 && x < 5.3 && y > 51.9 && y < 52.2),
        `${name}: ${feature.id} is not around Utrecht`,
      );
      /* an area ends where it starts */
      if (geometry.type === 'Polygon') {
        for (const ring of geometry.coordinates) {
          assert.deepEqual(ring[0], ring.at(-1), feature.id);
        }
      }
    }
  }
  for (const [name, map] of Object.entries(maps)) {
    assert.ok(map.layers.length > 0, name);
    for (const layer of map.layers) {
      if (overlays?.has(layer.data ?? '')) {
        continue;
      }
      const set = held.byId.get(layer.data ?? '');
      assert.ok(set, `${name}: ${layer.name} shows data that is not there`);
      const found = keep(layer.filter ?? '', set.features, called);
      assert.ok(!('error' in found), `${name}: ${layer.name}: ${'error' in found ? found.error : ''}`);
      if ('error' in found) {
        continue;
      }
      assert.ok(found.features.length > 0, `${name}: ${layer.name} keeps nothing`);
      if (layer.filter) {
        assert.ok(found.features.length < set.features.length, `${name}: ${layer.name} keeps all`);
      }
    }
  }
  /* the data says what the knowledge graph says: a substation is in the region that contains it, a feeder starts at
     the substation that feeds it and goes through the transformers it supplies */
  const nameOf = (id: string): string =>
    present(
      graph.nodes.find(node => node.id === id),
      'graph.nodes.find(node => node.id === id)',
    ).name;
  for (const [from, relation, to] of graph.edges) {
    const [a, b] = [called(nameOf(from)), called(nameOf(to))];
    if (relation === 'contains') {
      assert.deepEqual(keep(`within('${nameOf(from)}')`, [present(b, 'b')], called), { features: [b] }, nameOf(to));
      assert.equal(present(b, 'b').properties.region, nameOf(from));
    }
    if (relation === 'feeds') {
      assert.equal(present(b, 'b').properties.substation, nameOf(from));
      assert.deepEqual(
        (present(b, 'b').geometry as { coordinates: Position[] }).coordinates[0],
        present(a, 'a').geometry.coordinates,
      );
    }
    if (relation === 'supplies') {
      assert.equal(present(b, 'b').properties.feeder, nameOf(from));
      assert.ok(
        (present(a, 'a').geometry as { coordinates: Position[] }).coordinates.some(
          place => String(place) === String(present(b, 'b').geometry.coordinates),
        ),
        `${nameOf(from)} does not go through ${nameOf(to)}`,
      );
    }
  }
  /* the outages that are open are the ones the report of the outages counts */
  const open = keep("status = 'open'", present(sets.Outages, 'sets.Outages').features, called);
  assert.ok('features' in open);
  assert.equal(open.features.length, 3);
  assert.equal(
    open.features.reduce((sum, feature) => sum + Number(feature.properties.homes), 0),
    412,
  );
});
