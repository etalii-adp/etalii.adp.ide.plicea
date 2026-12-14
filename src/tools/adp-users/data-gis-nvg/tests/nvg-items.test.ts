/* The elements of NATO Vector Graphics data as Link lists and updates them (service/items/items.ts): by their uri, or
   @ and their place where they have none, under the labels of their groups; an update is a splice of the text alone. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { items } from '../service/items/items';

const FILE = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<!-- kept as it is -->',
  '<nvg xmlns="https://tide.act.nato.int/schemas/2012/10/nvg" version="2.0.2">',
  '  <point uri="urn:unit:1" x="5.12" y="52.09" label="HQ 1" symbol="app6d:10031000001211000000"/>',
  '  <g label="Area">',
  '    <polyline points="5.1,52.0 5.2,52.05" label="Phase line"/>',
  '  </g>',
  '</nvg>',
  '',
].join('\n');

test('NATO Vector Graphics data lists its elements by uri or place, under the labels of their groups', () => {
  assert.deepEqual(
    items.items(items.read(FILE)).map(one => [one.key, one.id, one.name, one.path.join('/'), one.what]),
    [
      ['urn:unit:1', 'urn:unit:1', 'HQ 1', '', 'point'],
      ['@2', undefined, 'Area', '', 'g'],
      ['@2.1', undefined, 'Phase line', 'Area', 'polyline'],
    ],
  );
  assert.deepEqual(items.items('<nvg'), []);
});

test('an NVG element that is linked takes the new id as its uri and the new name as its label, and nothing else changes', () => {
  const updated = items.update(FILE, { key: '@2.1', newId: 'k3m9x0a2b1', name: 'Phase line Blue' });
  assert.ok(updated);
  assert.equal(
    updated,
    FILE.replace(
      '<polyline points="5.1,52.0 5.2,52.05" label="Phase line"/>',
      '<polyline points="5.1,52.0 5.2,52.05" label="Phase line Blue" uri="k3m9x0a2b1"/>',
    ),
  );
  const renamed = items.update(FILE, { key: 'urn:unit:1', name: 'HQ <1>' });
  assert.ok(renamed?.includes('label="HQ &lt;1&gt;"'));
  assert.deepEqual(
    items.items(updated).map(one => one.key),
    ['urn:unit:1', '@2', 'k3m9x0a2b1'],
  );
  assert.equal(items.update(FILE, { key: 'urn:none', name: 'X' }), undefined);
  assert.ok(items.accepts('k3m9x0a2b1'));
  assert.ok(!items.accepts('has space'));
});
