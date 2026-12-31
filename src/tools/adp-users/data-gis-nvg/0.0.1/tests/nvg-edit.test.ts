/* The changes the map, the table, the Toolbox and the Properties make to NATO Vector Graphics data (format/edit.ts,
   client/changes.ts): each a splice of the text, so that comments and the rest stay as they were; an element drawn gets
   a uri; a point, a line and an area take the places they are given, one point of several its own, and a shape given
   by a center is moved as far as it was. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  pointXml,
  shapeXml,
  uriIn,
  withAdded,
  withAttribute,
  withPlaceAt,
  withPlaces,
  withRemoved,
} from '../format/edit';
import { allOf, readNvg } from '../format/read-nvg';
import { drawnXml, reshaped } from '../client/operations';
import { nth, present } from '../../../../../core/platform/present';

const FILE = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<!-- kept as it is -->',
  '<nvg xmlns="https://tide.act.nato.int/schemas/2012/10/nvg" version="2.0.2">',
  '  <point uri="urn:unit:1" x="5.12" y="52.09" label="HQ 1"/>',
  '  <multipoint uri="urn:many" points="1,1 2,2"/>',
  '  <circle uri="urn:round" cx="4" cy="51" r="1000"/>',
  '</nvg>',
  '',
].join('\n');
const elementOf = (text: string, key: string) => allOf(readNvg(text).elements).find(one => one.key === key);

test('an element that is added gets a uri and comes at the end, the rest of the text as it was', () => {
  const xml = pointXml([6, 53], { label: 'New & old', symbol: 'app6d:10031000001211000000' });
  const uri = present(uriIn(xml), 'uriIn(xml)');
  assert.match(uri, /^urn:plicea:[0-9a-z]{25}$/);
  const text = withAdded(FILE, xml);
  assert.ok(text.startsWith(nth(FILE.split('</nvg>'), 0)));
  const added = present(elementOf(text, uri), 'elementOf(text, uri)');
  assert.equal(added.label, 'New & old');
  assert.deepEqual(added.places, [[6, 53]]);
  assert.ok(text.includes('<!-- kept as it is -->'));
});

test('a line and an area are drawn through their places, an area without its closing place', () => {
  assert.match(
    shapeXml('polyline', [
      [1, 2],
      [3, 4],
    ]),
    /^<polyline points="1,2 3,4" uri="urn:plicea:/,
  );
  const area = drawnXml({
    type: 'Polygon',
    coordinates: [
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 0],
      ],
    ],
  });
  assert.match(area, /^<polygon points="0,0 1,0 1,1" /);
});

test('the Properties set and take away an attribute, and Delete removes elements', () => {
  let text = withAttribute(FILE, 'urn:unit:1', 'label', 'HQ 2');
  assert.equal(present(elementOf(text, 'urn:unit:1'), "elementOf(text, 'urn:unit:1')").label, 'HQ 2');
  text = withAttribute(text, 'urn:unit:1', 'label', '');
  assert.equal(present(elementOf(text, 'urn:unit:1'), "elementOf(text, 'urn:unit:1')").label, undefined);
  text = withRemoved(text, ['urn:unit:1', 'urn:round', 'urn:none']);
  assert.equal(elementOf(text, 'urn:unit:1'), undefined);
  assert.equal(elementOf(text, 'urn:round'), undefined);
  assert.ok(elementOf(text, 'urn:many'));
});

test('a point moves to its place, one point of several alone, and a circle as far as its outline moved', () => {
  assert.deepEqual(
    present(
      elementOf(withPlaces(FILE, 'urn:unit:1', [[7, 50]]), 'urn:unit:1'),
      "elementOf(withPlaces(FILE, 'urn:unit:1', [[7, 50]]), 'urn...",
    ).places,
    [[7, 50]],
  );
  assert.deepEqual(
    present(
      elementOf(withPlaceAt(FILE, 'urn:many', 2, [9, 9]), 'urn:many'),
      "elementOf(withPlaceAt(FILE, 'urn:many', 2, [9, 9]), 'urn:...",
    ).places,
    [
      [1, 1],
      [9, 9],
    ],
  );
  assert.deepEqual(
    present(
      elementOf(reshaped(FILE, 'n.urn:many#1', { type: 'Point', coordinates: [3, 3] }), 'urn:many'),
      "elementOf(reshaped(FILE, 'n.urn:many#1', { type: 'Point',...",
    ).places,
    [
      [3, 3],
      [2, 2],
    ],
  );
  const circle = present(elementOf(FILE, 'urn:round'), "elementOf(FILE, 'urn:round')");
  const moved = reshaped(FILE, 'n.urn:round', { type: 'Polygon', coordinates: [[[0, 0]]] });
  const now = present(elementOf(moved, 'urn:round'), "elementOf(moved, 'urn:round')");
  assert.notDeepEqual(now.places, circle.places);
  assert.ok(Math.abs(present(now.places[0], 'now.places[0]')[1] - 51) > 0.5);
});

test('a text that is not well-formed is refused, not changed', () => {
  assert.throws(() => withAdded('<nvg', pointXml([0, 0])), /not well-formed XML at line 1/);
});
