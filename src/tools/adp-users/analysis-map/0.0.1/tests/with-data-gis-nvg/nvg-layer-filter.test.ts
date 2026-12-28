/* The filter of a map view's layer over NATO Vector Graphics data (etalii.adp spec 117, FR-051): the attributes of its
   elements (type, uri, label, symbol, modifiers by name) are what it keeps to, and near() finds an NVG element as it
   finds a GeoJSON feature. These go with data-gis-nvg where it is taken away. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nvgSource } from '../../../../data-gis-nvg/0.0.1/client/map/layers';
import { keep, loaded } from '../../client/filter';

const FILE = [
  '<nvg xmlns="https://tide.act.nato.int/schemas/2012/10/nvg" version="2.0.2">',
  '  <point uri="urn:unit:1" x="5.12" y="52.09" label="HQ 1" symbol="app6d:10031000001211000000" modifiers="T:1-1"/>',
  '  <point uri="urn:unit:2" x="5.5" y="52.5" label="Far away" symbol="app6d:10031000001613000000"/>',
  '  <polyline uri="urn:route" points="5.1,52.0 5.2,52.05" label="Route"/>',
  '</nvg>',
].join('\n');

test('a filter keeps NVG elements by their attributes, and near() finds one by its label', async () => {
  await loaded();
  const features = nvgSource.features(FILE);
  const called = (name: string) =>
    features.find(one => String(one.properties.name).toLowerCase() === name.toLowerCase());
  const ids = (filter: string): string[] => {
    const kept = keep(filter, features, called);
    assert.ok(!('error' in kept), filter);
    return 'error' in kept ? [] : kept.features.map(one => one.id);
  };
  assert.deepEqual(ids("type = 'point'"), ['urn:unit:1', 'urn:unit:2']);
  assert.deepEqual(ids("symbol CONTAINS '1613'"), ['urn:unit:2']);
  assert.deepEqual(ids("T = '1-1'"), ['urn:unit:1']);
  assert.deepEqual(ids("near('HQ 1', 20)"), ['urn:unit:1', 'urn:route']);
});
