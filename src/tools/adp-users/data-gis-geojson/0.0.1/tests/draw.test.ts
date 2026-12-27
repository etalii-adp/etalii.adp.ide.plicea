/* Drawing GeoJSON on a map: what a finished drawing is, what is added, and how a feature is moved and reshaped by its
   corners. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addDrawn,
  AREA,
  betweenOf,
  drawn,
  erase,
  LINE,
  moved,
  POINT,
  reshape,
  withCorner,
  withNewCorner,
  withoutCorner,
  toPlane,
} from '../../../../libraries/library-geo/0.0.1/public';
import type { GeoDocument, Geometry, Position } from '../document';
import { nth, present } from '../../../../../core/platform/present';

const places: Position[] = [
  [5, 52],
  [5.01, 52],
  [5.01, 52.01],
];

test('a drawing is a point, a line of two places or more, or an area of three corners or more, closed where it starts', () => {
  assert.deepEqual(drawn(POINT, [[5, 52]]), { type: 'Point', coordinates: [5, 52] });
  assert.equal(drawn(LINE, [[5, 52]]), null);
  assert.equal(
    drawn(LINE, [
      [5, 52],
      [5, 52],
    ]),
    null,
    'a double click on one place is not a line',
  );
  assert.deepEqual(drawn(LINE, places.slice(0, 2)), { type: 'LineString', coordinates: places.slice(0, 2) });
  assert.equal(drawn(AREA, places.slice(0, 2)), null);
  assert.deepEqual(drawn(AREA, [...places, nth(places, 2)]), {
    type: 'Polygon',
    coordinates: [[...places, places[0]]],
  });
});

test('what is drawn is added with an id no other feature has, and is named for what it is; it is reshaped and taken away by its id', () => {
  const doc: GeoDocument = {
    type: 'FeatureCollection',
    features: [{ type: 'Feature', id: 'f2', geometry: { type: 'Point', coordinates: [0, 0] }, properties: {} }],
  };
  const id = addDrawn(doc, { type: 'LineString', coordinates: places.slice(0, 2) });
  assert.match(id, /^[0-9a-z]{25}$/);
  assert.equal(nth(doc.features, 1).properties.name, 'New line');
  const point = addDrawn(doc, { type: 'Point', coordinates: [1, 1] });
  assert.match(point, /^[0-9a-z]{25}$/);
  assert.notEqual(point, id);
  reshape(doc, id, { type: 'LineString', coordinates: places });
  assert.equal((nth(doc.features, 1).geometry as { coordinates: Position[] }).coordinates.length, 3);
  erase(doc, ['f2', point]);
  assert.deepEqual(
    doc.features.map(feature => feature.id),
    [id],
  );
});

test('a feature that is dragged moves as far on the map as the pointer went, whatever its latitude', () => {
  const zoom = 14;
  const line: Geometry = { type: 'LineString', coordinates: places.slice(0, 2) };
  const after = moved(line, 30, -20, zoom) as { coordinates: Position[] };
  after.coordinates.forEach((place, at) => {
    const [from, to] = [toPlane(nth(places, at), zoom), toPlane(place, zoom)];
    assert.ok(Math.abs(to.x - from.x - 30) < 0.05 && Math.abs(to.y - from.y + 20) < 0.05, `place ${at} went elsewhere`);
  });
});

test('an area is reshaped by its corners and keeps its ring closed; it keeps three corners and a line two', () => {
  const area = present(drawn(AREA, places), 'drawn(AREA, places)');
  const dragged = withCorner(area, { ring: 0, at: 0 }, [4.99, 51.99]) as { coordinates: Position[][] };
  assert.deepEqual(nth(dragged.coordinates, 0)[0], [4.99, 51.99]);
  assert.deepEqual(nth(dragged.coordinates, 0).at(-1), [4.99, 51.99], 'the ring no longer ends where it starts');
  const more = withNewCorner(area, { ring: 0, at: 2 }, [5, 52.01]);
  const ring = nth((more as { coordinates: Position[][] }).coordinates, 0);
  assert.equal(ring.length, 5);
  assert.deepEqual(ring[3], [5, 52.01]);
  assert.equal(withoutCorner(area, { ring: 0, at: 1 }), null, 'an area of three corners lost one');
  assert.equal(
    nth((withoutCorner(more, { ring: 0, at: 1 }) as { coordinates: Position[][] }).coordinates, 0).length,
    4,
  );
  const line = present(drawn(LINE, places), 'drawn(LINE, places)');
  assert.equal(betweenOf(line).length, 2, 'a line has a dot between each two places, and none after its end');
  assert.equal(betweenOf(area).length, 3, 'an area has a dot between each two corners, its last and first too');
  assert.equal(
    withoutCorner(present(drawn(LINE, places.slice(0, 2)), 'drawn(LINE, places.slice(0, 2))'), { ring: 0, at: 0 }),
    null,
  );
});
