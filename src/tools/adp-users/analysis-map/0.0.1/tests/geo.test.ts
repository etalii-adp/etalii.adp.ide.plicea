/* The maps: where a place is on the plane the tiles are cut from, the tiles a map needs, how a map fits what it shows,
   distances and areas, the language a layer is filtered in, and the GeoJSON data and the map views of the example. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  boxOf,
  fit,
  inside,
  kmBetween,
  standInsFor,
  tilesFor,
  TILE,
  toPlace,
  toPlane,
} from '../../../../libraries/library-geo/0.0.1/public';
import { NAME_GAP, namePlace, POINT_SIZE } from '../../../../libraries/library-geo/0.0.1/client/label';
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

test('a place is on the plane where the tiles of OpenStreetMap have it, and the plane leads back to the place', () => {
  /* the tile a place is in, as the wiki of OpenStreetMap works it out */
  const tileOf = ([longitude, latitude]: Position, zoom: number): [number, number] => {
    const radians = (latitude * Math.PI) / 180;
    return [
      Math.floor(((longitude + 180) / 360) * 2 ** zoom),
      Math.floor(((1 - Math.asinh(Math.tan(radians)) / Math.PI) / 2) * 2 ** zoom),
    ];
  };
  for (const place of [
    [5.1214, 52.0907],
    [-73.9857, 40.7484],
    [151.2153, -33.8568],
    [0, 0],
  ] as Position[]) {
    for (const zoom of [3, 11, 16]) {
      const on = toPlane(place, zoom);
      assert.deepEqual([Math.floor(on.x / TILE), Math.floor(on.y / TILE)], tileOf(place, zoom));
      const back = toPlace(on.x, on.y, zoom);
      assert.ok(Math.abs(back[0] - place[0]) < 1e-9 && Math.abs(back[1] - place[1]) < 1e-9);
    }
  }
  /* the plane is twice as large a zoom further, also between two levels of tiles */
  assert.ok(Math.abs(toPlane([5, 52], 12).x - 2 * toPlane([5, 52], 11).x) < 1e-6);
  assert.ok(Math.abs(toPlane([5, 52], 11.5).x - Math.SQRT2 * toPlane([5, 52], 11).x) < 1e-6);
});

test('the tiles of a map cover its room, at the nearest level, round the earth and not over the poles', () => {
  const covers = (zoom: number, at: Position = [5.1, 52.09]): void => {
    const tiles = tilesFor(at, zoom, 900, 500, 0);
    for (let x = 0; x <= 900; x += 50) {
      for (let y = 0; y <= 500; y += 50) {
        assert.ok(
          tiles.some(t => t.left <= x && x <= t.left + t.size && t.top <= y && y <= t.top + t.size),
          `nothing at ${x}, ${y} with zoom ${zoom}`,
        );
      }
    }
    assert.equal(new Set(tiles.map(tile => tile.key)).size, tiles.length);
  };
  covers(12);
  covers(11.5);
  covers(11.25);
  assert.deepEqual([...new Set(tilesFor([5.1, 52.09], 12, 900, 500).map(tile => tile.level))], [12]);
  assert.deepEqual([...new Set(tilesFor([5.1, 52.09], 11.75, 900, 500).map(tile => tile.level))], [12]);
  assert.deepEqual([...new Set(tilesFor([5.1, 52.09], 11.25, 900, 500).map(tile => tile.level))], [11]);
  /* a tile that is drawn smaller than it is, and one that is drawn larger */
  assert.ok(nth(tilesFor([5.1, 52.09], 11.75, 900, 500), 0).size < TILE);
  assert.ok(nth(tilesFor([5.1, 52.09], 11.25, 900, 500), 0).size > TILE);
  /* the middle of the room is in the tile of the place */
  const middle = tilesFor([5.1214, 52.0907], 12, 900, 500).find(
    t => t.left <= 450 && 450 < t.left + TILE && t.top <= 250 && 250 < t.top + TILE,
  );
  assert.deepEqual([middle?.x, middle?.y], [2106, 1351]);
  /* across the date line the tiles go on from the other side of the earth; over a pole there are none */
  const round = tilesFor([179.9, 0], 3, 900, 500);
  assert.ok(round.every(tile => tile.x >= 0 && tile.x < 8 && tile.y >= 0 && tile.y < 8));
  assert.ok(round.some(tile => tile.x === 0) && round.some(tile => tile.x === 7));
  assert.ok(tilesFor([0, 84], 3, 900, 900).every(tile => tile.y >= 0));
});

test('a tile that has not come is stood in for by one of another level that has, so that a zoom never empties the map', () => {
  const at: Position = [5.1214, 52.0907];
  const room = [at, 12, 900, 500] as const;
  const now = tilesFor(...room);
  const before = new Set(tilesFor(at, 12, 900, 500, undefined, 11).map(tile => tile.key));
  /* zoomed in from level 11: every tile of 12 that has not come has its parent of 11 under it, placed where it covers it */
  const parents = standInsFor(
    now,
    () => false,
    key => before.has(key),
    ...room,
  );
  assert.ok(parents.length > 0 && parents.every(tile => tile.level === 11));
  for (const tile of now) {
    const parent = parents.find(p => p.column === Math.floor(tile.column / 2) && p.y === Math.floor(tile.y / 2));
    assert.ok(parent, `nothing under ${tile.key}`);
    assert.ok(Math.abs(parent.left - tile.left + (tile.column % 2) * (tile.size - 1)) <= 1);
    assert.ok(Math.abs(parent.size - 1 - 2 * (tile.size - 1)) <= 1);
  }
  /* once a tile is done, nothing stands in for it; once all are, nothing stands in at all */
  const done = new Set(now.slice(0, 3).map(tile => tile.key));
  const fewer = standInsFor(
    now,
    key => done.has(key),
    key => before.has(key),
    ...room,
  );
  assert.ok(fewer.length <= parents.length);
  assert.deepEqual(
    standInsFor(
      now,
      () => true,
      key => before.has(key),
      ...room,
    ),
    [],
  );
  /* zoomed out from level 13: the children of 13 stand in, and a level further away is drawn first, under the nearer */
  const finer = new Set(tilesFor(at, 12, 900, 500, undefined, 13).map(tile => tile.key));
  const children = standInsFor(
    now,
    () => false,
    key => finer.has(key),
    ...room,
  );
  assert.ok(children.length > 0 && children.every(tile => tile.level === 13));
  const mixed = standInsFor(
    now,
    () => false,
    key => finer.has(key) || key.startsWith('9/'),
    ...room,
  );
  assert.equal(nth(mixed, 0).level, 9);
  /* a parent is used before children, and nothing that has not come stands in */
  const both = standInsFor(
    now,
    () => false,
    key => finer.has(key) || before.has(key),
    ...room,
  );
  assert.ok(both.every(tile => tile.level === 11));
  assert.deepEqual(
    standInsFor(
      now,
      () => false,
      () => false,
      ...room,
    ),
    [],
  );
});

test('a map that shows everything has all of it in its room, and is no further away than that takes', () => {
  const box = present(boxOf(features), 'boxOf(features)');
  assert.deepEqual(box, { west: 5, south: 52, east: 5.3, north: 52.3 });
  for (const [width, height] of [
    [900, 500],
    [400, 700],
    [1600, 300],
  ] as const) {
    const { at, zoom } = fit(box, width, height, 40);
    const shows = (zoom: number): boolean => {
      const middle = toPlane(at, zoom);
      return features.every(feature =>
        (feature.geometry.type === 'Point' ? [feature.geometry.coordinates] : []).every(place => {
          const on = toPlane(place, zoom);
          const x = on.x - middle.x + width / 2;
          const y = on.y - middle.y + height / 2;
          return x >= 39.9 && x <= width - 39.9 && y >= 39.9 && y <= height - 39.9;
        }),
      );
    };
    assert.ok(shows(zoom), `not everything shows in ${width} by ${height}`);
    assert.ok(!shows(zoom + 0.25), `closer would do in ${width} by ${height}`);
  }
  /* one place alone is shown as close as a neighbourhood, not as close as a map goes */
  assert.equal(fit(present(boxOf([nth(features, 2)]), 'boxOf([features[2]])'), 900, 500).zoom, 15);
  assert.equal(boxOf([]), null);
});

test('how far two places are apart, and whether a place is inside an area', () => {
  /* a degree of latitude is 111.2 km anywhere, a degree of longitude at 60 degrees north half of that */
  assert.ok(Math.abs(kmBetween([5, 52], [5, 53]) - 111.19) < 0.05);
  assert.ok(Math.abs(kmBetween([5, 60], [6, 60]) - 55.6) < 0.05);
  assert.equal(kmBetween([5, 52], [5, 52]), 0);
  const rings = (square.geometry as { coordinates: Position[][] }).coordinates;
  assert.equal(inside([5.002, 52.008], rings), true);
  assert.equal(inside([5.005, 52.005], rings), false, 'in the hole');
  assert.equal(inside([5.011, 52.005], rings), false);
  assert.equal(inside([5.002, 52.011], rings), false);
});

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

test('a point has its name under it, centred across what it is drawn as, a little apart', () => {
  /* a dot: the middle of its button, under the dot and its ring */
  const dot = namePlace();
  assert.equal(dot.x, POINT_SIZE / 2);
  assert.ok(dot.y >= POINT_SIZE + NAME_GAP - 1, `a name ${dot.y} px down overlaps its dot`);
  /* a military symbol with a modifier written on its left and under it, and a headquarters' staff down to its place:
     centred across the symbol itself, under the whole picture */
  const mark = {
    svg: '',
    width: 78,
    height: 40,
    anchor: { x: 57, y: 12 },
    body: { x: 40, y: 0, width: 36, height: 24 },
  };
  assert.deepEqual(namePlace(mark), { x: 40 + 18 - 57, y: 40 - 12 + NAME_GAP });
  const staff = {
    svg: '',
    width: 74,
    height: 49,
    anchor: { x: 37, y: 49 },
    body: { x: 36, y: 0, width: 36, height: 24 },
  };
  assert.deepEqual(namePlace(staff), { x: 36 + 18 - 37, y: NAME_GAP });
  /* a picture that says no body of its own is centred as a whole */
  assert.deepEqual(namePlace({ svg: '', width: 20, height: 10, anchor: { x: 10, y: 5 } }), { x: 0, y: 5 + NAME_GAP });
});
