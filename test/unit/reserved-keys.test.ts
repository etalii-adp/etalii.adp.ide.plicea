/* A file that names a key which leads to the prototype of an object, `__proto__` above all, cannot be read and says why:
   the key is never written, nor passed over in silence (docs/lint-rules.md, What Aikido finds). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { entryKeysFrom, kindsKnownFrom } from '../../src/core/disk/entry-keys';
import { readSettings } from '../../src/core/disk/settings';
import { sameText } from '../../src/core/platform/same-text';

const RESERVED = ['__proto__', 'constructor', 'prototype'];
/* a kind whose schema names such a key for its entries, as a tool of someone else may */
entryKeysFrom(() => [
  [
    {
      $id: 'https://plicea.net/tools/test/reserved-keys.json',
      properties: { kind: { const: 'adp/test-reserved@0.0.1' } },
      $defs: {
        entry: {
          type: 'object',
          properties: JSON.parse(`{${RESERVED.map(key => `"${key}": { "type": "string" }`).join(', ')}}`) as object,
        },
      },
    },
  ],
]);
kindsKnownFrom(() => new Set(['test-reserved', 'document-text', 'structure-group']));

const HEAD = 'id: root0000\nname: "Root"\nkind: adp/structure-group@0.0.1\n';
const errorOf = (source: string): string => {
  const read = readSettings(source);
  return 'error' in read ? read.error : 'it is read';
};
const entry = (kind: string, key: string): string =>
  `${HEAD}children:\n  - { id: aaaa0000, file: a.txt, name: "A", kind: ${kind}, ${key}: x }\n`;

for (const key of RESERVED) {
  test(`settings with the key ${key} are refused, and the error names it`, () => {
    assert.match(errorOf(`${HEAD}settings:\n  ${key}: x\n`), new RegExp(`"${key}", which JavaScript keeps for itself`));
    assert.equal(errorOf(`${HEAD}settings:\n  theme: x\n`), 'it is read');
  });

  test(`an entry with the key ${key} is refused, where its kind is not known and where its kind names that key`, () => {
    const said = new RegExp(`"${key}", which JavaScript keeps for itself`);
    assert.match(errorOf(entry('adp/of-nobody@0.0.1', key)), said);
    assert.match(errorOf(entry('adp/test-reserved@0.0.1', key)), said);
  });

  test(`a place of an element called ${key} that is given twice is refused`, () => {
    const place = (x: number): string => `  - { place: ${key}, x: ${x}, y: 0 }\n`;
    assert.match(errorOf(`${HEAD}canvas:\n${place(1)}${place(2)}`), /a name that JavaScript keeps for itself/);
  });
}

test('two texts are the same only where every character is', () => {
  assert.equal(sameText('', ''), true);
  assert.equal(sameText('3f2a', '3f2a'), true);
  for (const other of ['3f2b', '4f2a', '3f2', '3f2a0', '']) assert.equal(sameText('3f2a', other), false, other);
});
