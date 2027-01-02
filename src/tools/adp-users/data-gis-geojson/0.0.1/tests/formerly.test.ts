/* GeoJSON data was called data-geojson until etalii.adp spec 117 (FR-039 to FR-042): a project whose .adp files name it
   so still opens its items as GeoJSON data, with no problem, and is written with what it is called now. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { kinds as kindsOf } from '../../../../../core/service/catalogue/kinds';
import { readLevel } from '../../../../../core/disk/level-reading';
import { readSettings, writeSettings } from '../../../../../core/disk/write-settings';
import { toolOf } from '../../../../../core/platform/kind';
import { typeNow } from '../../../../../core/platform/formerly';
import { kind } from '../tool';

const KINDS = kindsOf().map(one => ({
  type: one.type ?? '',
  name: one.name ?? '',
  storedSuffix: one.storedSuffix ?? '',
  storedFiles: [...(one.storedFiles ?? [])],
}));

const OLD = [
  '# Shared settings of this folder. Committed with the project.',
  'id: 3xrjzb951qy03w5ptgmyl0kps',
  'name: "Map data"',
  'kind: adp/structure-group@0.0.1',
  'accepts: [adp/data-geojson, adp/structure-group]',
  'children:',
  '  - { id: dkc8bpudxx4vwh9h9qbbo91ws, file: regions.geojson, name: "Regions", kind: adp/data-geojson@0.0.1 }',
  '',
].join('\n');

test('the former name of GeoJSON data is the kind it is now', () => {
  assert.equal(kind.name, 'data-gis-geojson');
  assert.equal(typeNow('adp/data-geojson@0.0.1'), 'adp/data-gis-geojson@0.0.1');
  assert.equal(typeNow('adp/data-geojson'), 'adp/data-gis-geojson');
  assert.equal(toolOf('adp/data-geojson@0.0.1'), 'adp/data-gis-geojson');
  /* any other type is itself */
  assert.equal(typeNow('adp/structure-group@0.0.1'), 'adp/structure-group@0.0.1');
});

test('an .adp that names data-geojson is read as GeoJSON data, with no error', () => {
  const read = readSettings(OLD);
  assert.ok(!('error' in read), 'error' in read ? read.error : '');
  if ('error' in read) {
    return;
  }
  assert.deepEqual(read.settings.accepts, ['adp/data-gis-geojson', 'adp/structure-group']);
  assert.equal(read.settings.children[0]?.kind, 'adp/data-gis-geojson@0.0.1');
  const level = readLevel('map-data', read.settings, [{ name: 'regions.geojson', folder: false }], KINDS);
  const regions = level.items.find(item => item.id === 'dkc8bpudxx4vwh9h9qbbo91ws');
  assert.equal(regions?.kind, 'adp/data-gis-geojson@0.0.1');
  assert.deepEqual(level.errors, []);
});

test('an .adp that named data-geojson is written with data-gis-geojson', () => {
  const read = readSettings(OLD);
  if ('error' in read) {
    assert.fail(read.error);
  }
  const written = writeSettings(read.settings);
  assert.ok(!written.includes('adp/data-geojson'), written);
  assert.match(written, /accepts: \[adp\/data-gis-geojson, adp\/structure-group\]/);
  assert.match(written, /kind: adp\/data-gis-geojson@0\.0\.1 \}/);
});

test('an .adp that accepts GeoJSON data by both its names accepts it once', () => {
  const both = OLD.replace('accepts: [', 'accepts: [adp/data-gis-geojson, ');
  const read = readSettings(both);
  if ('error' in read) {
    assert.fail(read.error);
  }
  assert.deepEqual(read.settings.accepts, ['adp/data-gis-geojson', 'adp/structure-group']);
});
