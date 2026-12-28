/* NATO Vector Graphics data as a source of the layers of map views (client/layers.ts, etalii.adp spec 117, FR-049 to
   FR-052): its elements as features with what a filter reads of them, and a drawing, a reshape and a removal made as
   splices of the text. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nvgSource } from '../client/map/layers';
import { present } from '../../../../../core/platform/present';

const FILE = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<nvg xmlns="https://tide.act.nato.int/schemas/2012/10/nvg" version="2.0.2">',
  '  <point uri="urn:unit:1" x="5.12" y="52.09" label="HQ 1" symbol="app6d:10031000001211000000" modifiers="T:1-1"/>',
  '  <polyline uri="urn:route" points="5.1,52.0 5.2,52.05" label="Route"/>',
  '</nvg>',
  '',
].join('\n');

test('the elements are features with their attributes for a filter', () => {
  const features = nvgSource.features(FILE);
  assert.deepEqual(
    features.map(one => [one.id, one.geometry.type]),
    [
      ['urn:unit:1', 'Point'],
      ['urn:route', 'LineString'],
    ],
  );
  assert.equal(present(features[0], 'features[0]').properties.type, 'point');
  assert.equal(present(features[0], 'features[0]').properties.symbol, 'app6d:10031000001211000000');
  assert.equal(present(features[0], 'features[0]').properties.T, '1-1');
  assert.equal(present(features[0], 'features[0]').properties.name, 'HQ 1');
  assert.deepEqual(nvgSource.features('<nvg'), [], 'a text that is not well-formed has no features');
});

test('a drawing, a reshape and a removal are splices of the text', () => {
  const box = { text: FILE };
  const made = nvgSource.apply(box, { add: { type: 'Point', coordinates: [5.15, 52.1] } }, false);
  assert.match(made, /^urn:plicea:/);
  assert.ok(box.text.includes(`uri="${made}"`));
  nvgSource.apply(
    box,
    {
      reshape: 'urn:route',
      geometry: {
        type: 'LineString',
        coordinates: [
          [5, 52],
          [5.3, 52.2],
        ],
      },
    },
    false,
  );
  assert.ok(box.text.includes('points="5,52 5.3,52.2"'));
  nvgSource.apply(box, { delete: ['urn:unit:1'] }, false);
  assert.ok(!box.text.includes('urn:unit:1'));
  assert.throws(() => nvgSource.apply({ text: '<nvg' }, { delete: ['x'] }, false), /not well-formed/);
});
