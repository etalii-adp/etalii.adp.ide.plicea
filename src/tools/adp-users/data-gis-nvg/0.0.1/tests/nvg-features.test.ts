/* The elements of an NVG file as the features of a map (etalii.adp spec 117, FR-006, research R8): the shapes NVG gives
   by a centre and measures are made on the sphere, in metres and in degrees clockwise from north, and each feature
   carries the key of its element and what a layer may filter on. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { kmBetween } from '../../../../libraries/library-geo/0.0.1/public';
import { bearingOf, destination, featuresOf } from '../client/map/geo';
import { readNvg } from '../format/read-nvg';
import { present } from '../../../../../core/platform/present';

const EVERY = readFileSync('src/tools/adp-users/data-gis-nvg/0.0.1/tests/fixtures/every-element.nvg', 'utf8');
const near = (a: number, b: number, within: number, what: string): void => {
  assert.ok(Math.abs(a - b) <= within, `${what}: ${a} is not within ${within} of ${b}`);
};

test('a place a distance away in a direction is that far, that way', () => {
  const from: [number, number] = [5, 52];
  const north = destination(from, 1000, 0);
  near(kmBetween(from, north), 1, 0.005, 'north');
  near(north[0], 5, 1e-6, 'north keeps its longitude');
  const east = destination(from, 2000, 90);
  near(kmBetween(from, east), 2, 0.005, 'east');
  near(bearingOf(from, east), 90, 0.1, 'the way east');
});

test('every element that can be drawn is a feature, a group its parts and a multipoint one point a place', () => {
  const features = featuresOf(readNvg(EVERY).elements);
  assert.deepEqual(
    features.map(feature => `${feature.id} ${feature.geometry.type}`),
    [
      'urn:unit:1 Point',
      '@2#1 Point',
      '@2#2 Point',
      '@3 LineString',
      'urn:area:1 Polygon',
      '@5 Polygon',
      '@6 Polygon',
      '@7 Polygon',
      '@8 LineString',
      '@9 Polygon',
      '@10 Polygon',
      '@11 Polygon',
      '@12 Polygon',
      '@13 Point',
      '@14.1 Point',
      '@14.2.1 Polygon',
      '@14.2.2 Point',
    ],
  );
  const unit = present(features[0], 'features[0]');
  assert.deepEqual(unit.properties, {
    type: 'point',
    uri: 'urn:unit:1',
    name: 'HQ',
    label: 'HQ',
    symbol: 'app6d:10031000001211000000',
    T: 'Alpha',
    W: '1200Z',
  });
  assert.equal(features.find(feature => feature.id === '@13')?.properties.name, 'Crossing & ford');
});

test('a circle is round at its radius, an ellipse turned, an arc band between its radii, and a corridor as wide as it says', () => {
  const features = featuresOf(readNvg(EVERY).elements);
  const ring = (id: string) => {
    const geometry = present(
      features.find(feature => feature.id === id),
      'features.find(feature => feature.id === id)',
    ).geometry;
    assert.equal(geometry.type, 'Polygon');
    return present(
      (geometry as { coordinates: Array<Array<[number, number]>> }).coordinates[0],
      '(geometry as { coordinates: Array<Array<[number, number]>...',
    );
  };
  const centre: [number, number] = [5, 52];
  for (const place of ring('@5')) {
    near(kmBetween(centre, place), 1.5, 0.01, 'the circle');
  }
  const ellipse = ring('@6').map(place => kmBetween(centre, place));
  near(Math.max(...ellipse), 2, 0.01, 'the long axis');
  near(Math.min(...ellipse), 1, 0.01, 'the short axis');
  /* the long axis is east turned 30 degrees clockwise: 120 degrees from north */
  const far = ring('@6').reduce((a, b) => (kmBetween(centre, a) > kmBetween(centre, b) ? a : b));
  near(Math.min(Math.abs(bearingOf(centre, far) - 120), Math.abs(bearingOf(centre, far) - 300)), 0, 3, 'its turn');
  const band = ring('@9').map(place => kmBetween(centre, place));
  near(Math.max(...band), 3, 0.01, 'the outer radius');
  near(Math.min(...band), 1, 0.01, 'the inner radius');
  const corridor = ring('@10');
  const line: Array<[number, number]> = [
    [5, 52],
    [5.4, 52.2],
  ];
  near(
    kmBetween(present(corridor[0], 'corridor[0]'), present(corridor.at(-2), 'corridor.at(-2)')),
    0.8,
    0.01,
    'the width at its start',
  );
  near(
    kmBetween(present(line[0], 'line[0]'), present(corridor[0], 'corridor[0]')),
    0.4,
    0.01,
    'half the width each side',
  );
});
