/* The keys a kind lets the entry of one of its files carry (etalii.adp spec 117, FR-016, FR-028,
   contracts/adp-entry.md): read where the kind's settings schema names them under $defs/entry, refused elsewhere as any
   other key is, checked against that schema, written after the common keys in the order the schema lists them, and
   changed on that entry's line alone. */
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { entryKeysFrom, entryKeysOf, kindsKnownFrom } from '../../src/core/loader/entry-keys';
import { plainOf, readSettings, writeSettings } from '../../src/core/disk/write-settings';
import type { Settings } from '../../src/core/platform/adp-file';

const SCHEMAS = [
  {
    $id: 'https://plicea.net/tools/test/entry-keys.json',
    properties: { kind: { const: 'adp/test-entry-keys@0.0.1' } },
    $defs: {
      entry: {
        type: 'object',
        properties: {
          nvg: { enum: ['2.0.2'], title: 'NVG version' },
          base: { type: 'string', pattern: '^[a-z0-9-]+$' },
        },
        additionalProperties: false,
      },
    },
  },
];
entryKeysFrom(() => [SCHEMAS]);
const KNOWN = new Set(['test-entry-keys', 'document-text', 'structure-group']);
kindsKnownFrom(() => KNOWN);

const LEVEL = (line: string): string =>
  [
    'id: root0000',
    'name: "Map data"',
    'kind: adp/structure-group@0.0.1',
    'children:',
    '  - { id: aaaa0000, file: a.txt, name: "A", kind: adp/document-text@0.0.1 }',
    line,
    '  - { id: cccc0000, file: c.txt, name: "C", kind: adp/document-text@0.0.1 }',
    '',
  ].join('\n');
const read = (text: string): Settings => {
  const found = readSettings(text);
  if ('error' in found) {
    throw new Error(found.error);
  }
  return found.settings;
};

test('a kind names the keys of its entries in the order its schema lists them', () => {
  assert.deepEqual(
    entryKeysOf('adp/test-entry-keys@0.0.1').map(one => one.key),
    ['nvg', 'base'],
  );
  assert.deepEqual(entryKeysOf('adp/document-text@0.0.1'), []);
});

test('the entry of a file of the kind carries its keys, and they read and write back as they were', () => {
  const text = LEVEL(
    '  - { id: bbbb0000, file: area.nvg, name: "Area", kind: adp/test-entry-keys@0.0.1, nvg: 2.0.2, base: opentopomap }',
  );
  const settings = read(text);
  assert.deepEqual(settings.children[1]?.keys, { nvg: '2.0.2', base: 'opentopomap' });
  assert.equal(writeSettings(settings), text);
  /* the keys of a kind are checked as they are read, and are not of the common form of an entry */
  assert.ok((plainOf(settings).children as Array<Record<string, unknown>>).every(entry => !('keys' in entry)));
});

test('a key the kind does not name, a key on an entry of another kind and a value the schema refuses are errors', () => {
  const error = (line: string): string => {
    const found = readSettings(LEVEL(line));
    return 'error' in found ? found.error : '';
  };
  assert.match(
    error('  - { id: bbbb0000, file: area.nvg, name: "Area", kind: adp/test-entry-keys@0.0.1, zoom: 3 }'),
    /has the key "zoom", which its form does not know/,
  );
  assert.match(
    error('  - { id: bbbb0000, file: b.txt, name: "B", kind: adp/document-text@0.0.1, nvg: 2.0.2 }'),
    /has the key "nvg", which its form does not know/,
  );
  assert.match(
    error('  - { id: bbbb0000, file: area.nvg, name: "Area", kind: adp/test-entry-keys@0.0.1, nvg: 1.5.0 }'),
    /nvg is "1\.5\.0", and is one of 2\.0\.2/,
  );
  assert.match(
    error('  - { id: bbbb0000, file: area.nvg, name: "Area", kind: adp/test-entry-keys@0.0.1, base: "Open Topo" }'),
    /base is "Open Topo", which is not of the shape/,
  );
});

test('setting a key rewrites only the line of its entry, with the keys in the order of the schema', () => {
  const before = LEVEL('  - { id: bbbb0000, file: area.nvg, name: "Area", kind: adp/test-entry-keys@0.0.1 }');
  const settings = read(before);
  const keys: Record<string, string> = { base: 'opentopomap' };
  present(settings.children[1], 'settings.children[1]').keys = keys;
  keys.nvg = '2.0.2';
  const after = writeSettings(settings);
  const changed = after.split('\n').filter((line, at) => line !== before.split('\n')[at]);
  assert.deepEqual(changed, [
    '  - { id: bbbb0000, file: area.nvg, name: "Area", kind: adp/test-entry-keys@0.0.1, nvg: 2.0.2, base: opentopomap }',
  ]);
  /* taken out again, the line is as it was */
  delete present(settings.children[1], 'settings.children[1]').keys;
  assert.equal(writeSettings(settings), before);
});

test('the entry of a kind no tool knows keeps its keys, and the file reads and writes back as it was', () => {
  {
    const text = LEVEL(
      '  - { id: bbbb0000, file: area.nvg, name: "Area", kind: adp/data-gone@0.0.1, nvg: 2.0.2, zoom: far }',
    );
    const settings = read(text);
    assert.equal(settings.children.length, 3);
    assert.deepEqual(settings.children[1]?.keys, { nvg: '2.0.2', zoom: 'far' });
    assert.equal(writeSettings(settings), text);
    /* a kind a tool knows is held to its keys as before */
    const found = readSettings(
      LEVEL('  - { id: bbbb0000, file: b.txt, name: "B", kind: adp/document-text@0.0.1, nvg: 2.0.2 }'),
    );
    assert.match('error' in found ? found.error : '', /has the key "nvg", which its form does not know/);
  }
});
