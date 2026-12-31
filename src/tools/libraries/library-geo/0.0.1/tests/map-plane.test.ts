/* A map: where a place is on the plane the tiles are cut from, the tiles a map needs, how a map fits what it shows,
   distances and areas, what a feature is called, and the sources a map view takes its layers from. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  boxOf,
  fit,
  hearSources,
  inside,
  isWithin,
  kmBetween,
  kmFrom,
  linkOf,
  nameOf,
  offerSource,
  propertiesOf,
  says,
  sourceOf,
  standInsFor,
  tilesFor,
  TILE,
  toPlace,
  toPlane,
} from '../public';
import type { GeoFeature, GeoSource, Position } from '../public';
import { NAME_GAP, namePlace, POINT_SIZE } from '../client/label';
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
  /* one place alone is shown as close as a neighborhood, not as close as a map goes */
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

test('a point has its name under it, centered across what it is drawn as, a little apart', () => {
  /* a dot: the middle of its button, under the dot and its ring */
  const dot = namePlace();
  assert.equal(dot.x, POINT_SIZE / 2);
  assert.ok(dot.y >= POINT_SIZE + NAME_GAP - 1, `a name ${dot.y} px down overlaps its dot`);
  /* a military symbol with a modifier written on its left and under it, and a headquarters' staff down to its place:
     centered across the symbol itself, under the whole picture */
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
  /* a picture that says no body of its own is centered as a whole */
  assert.deepEqual(namePlace({ svg: '', width: 20, height: 10, anchor: { x: 10, y: 5 } }), { x: 0, y: 5 + NAME_GAP });
});

test('a feature is as far from an area as its closest place, and no way at all once it is inside', () => {
  const [within, beside] = [point('in', [5.002, 52.002]), point('out', [5.02, 52.005])];
  assert.equal(isWithin(within, square), true);
  assert.equal(isWithin(point('hole', [5.005, 52.005]), square), false, 'the hole of an area is outside it');
  assert.equal(isWithin(within, beside), false, 'nothing is inside what is no area');
  assert.equal(kmFrom(within, square), 0);
  assert.equal(kmFrom(line, square), 0, 'a line that starts inside');
  /* a hundredth of a degree of longitude at 52 degrees north is some 685 meters */
  assert.ok(Math.abs(kmFrom(beside, square) - 0.88) < 0.05, String(kmFrom(beside, square)));
});

test('a feature is called by its name or else its id, is found by what any of its properties says, and name is the first column', () => {
  const pump = point('p1', [5, 52], { kind: 'Pump', name: 'North pump' });
  const bare: GeoFeature = { ...point('p2', [5, 52]), properties: { depth: 12 } };
  assert.deepEqual([nameOf(pump), nameOf(bare)], ['North pump', 'p2']);
  assert.deepEqual(propertiesOf([bare, pump]), ['name', 'depth', 'kind']);
  assert.deepEqual(
    ['', 'pump', 'p2', '12', 'south'].map(looked => [pump, bare].filter(one => says(one, looked)).map(one => one.id)),
    [['p1', 'p2'], ['p1'], ['p2'], ['p2'], []],
  );
});

test('a source is offered by the name of its kind once, and who listens hears it until they stop', () => {
  const source: GeoSource = { kind: 'data-gis-geojson', empty: () => ({}), features: () => [], apply: () => '' };
  let heard = 0;
  const stop = hearSources(() => heard++);
  offerSource(source);
  offerSource(source);
  assert.equal(heard, 1, 'the same source again is nothing new');
  assert.equal(sourceOf('data-gis-geojson'), source);
  stop();
  offerSource({ ...source, link: feature => ({ key: `of ${feature.id}` }) });
  assert.equal(heard, 1);
  assert.deepEqual(linkOf(source, { id: 'a', properties: {} }), { key: 'a', id: 'a' });
  assert.deepEqual(linkOf(present(sourceOf('data-gis-geojson'), 'source'), { id: 'a', properties: {} }), {
    key: 'of a',
  });
});
