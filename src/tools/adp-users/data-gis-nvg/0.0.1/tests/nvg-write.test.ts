/* Every change of an NVG file is one splice, and nothing else of the file changes (etalii.adp spec 117, FR-007,
   SC-006): comments, foreign attributes, metadata and extension stay byte for byte as they were. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readNvg } from '../format/read-nvg';
import { applied, attributeSet, inserted, removed, replaced, type Splice } from '../format/write';

const EVERY = readFileSync('src/tools/adp-users/data-gis-nvg/0.0.1/tests/fixtures/every-element.nvg', 'utf8');
/* the lines a splice changes, as before and after */
function changed(splice: Splice, text = EVERY): { gone: string[]; come: string[]; after: string } {
  const after = applied(text, splice);
  const a = text.split('\n');
  const b = after.split('\n');
  return { gone: a.filter(line => !b.includes(line)), come: b.filter(line => !a.includes(line)), after };
}

test('an attribute is set where it is written, added at the end of its start tag, and taken out with its space', () => {
  const document = readNvg(EVERY);
  const set = changed(attributeSet(document, 'urn:unit:1', 'label', 'HQ <main>'));
  assert.deepEqual(set.gone, [
    '  <point uri="urn:unit:1" x="5.12" y="52.09" label="HQ" symbol="app6d:10031000001211000000" modifiers="T:Alpha;W:1200Z">',
  ]);
  assert.deepEqual(set.come, [
    '  <point uri="urn:unit:1" x="5.12" y="52.09" label="HQ &lt;main&gt;" symbol="app6d:10031000001211000000" modifiers="T:Alpha;W:1200Z">',
  ]);
  assert.equal(readNvg(set.after).elements[0]?.label, 'HQ <main>');
  const added = changed(attributeSet(document, '@3', 'label', 'Route'));
  assert.deepEqual(added.come, ['  <polyline points="5.0,52.0 5.5,52.5 6,52" label="Route"/>']);
  const gone = changed(attributeSet(document, 'urn:area:1', 'style', undefined));
  assert.deepEqual(gone.come, ['  <polygon uri="urn:area:1" points="4.9,51.9 5.3,51.9 5.3,52.3 4.9,51.9"/>']);
});

test('an element is replaced in its place, added after its last sibling with their indentation, and taken out with its line', () => {
  const document = readNvg(EVERY);
  const swap = changed(replaced(document, '@5', '<circle cx="5" cy="52" r="2500"/>'));
  assert.deepEqual(
    [swap.gone, swap.come],
    [['  <circle cx="5" cy="52" r="1500"/>'], ['  <circle cx="5" cy="52" r="2500"/>']],
  );
  const add = changed(inserted(document, '<point uri="urn:new" x="6" y="53"/>'));
  assert.deepEqual(add.come, ['  <point uri="urn:new" x="6" y="53"/>']);
  assert.equal(readNvg(add.after).elements.at(-1)?.key, 'urn:new');
  const into = changed(inserted(document, '<point x="7" y="8"/>', 'urn:group:1'));
  assert.deepEqual(into.come, ['    <point x="7" y="8"/>']);
  assert.deepEqual(
    readNvg(into.after)
      .elements.find(element => element.key === 'urn:group:1')
      ?.children?.map(child => child.key),
    ['@14.1', '@14.2', '@14.3'],
  );
  const out = changed(removed(document, '@7'));
  assert.deepEqual([out.gone, out.come], [['  <rect cx="5" cy="52" rx="2000" ry="1000"/>'], []]);
  assert.equal(out.after.split('\n').length, EVERY.split('\n').length - 1);
});

test('what NVG does not know of stays byte for byte through every kind of change', () => {
  const document = readNvg(EVERY);
  const kept = [
    '<!-- every element of NVG 2.0, as the reader is held to -->',
    'x:note="kept"',
    '<metadata><x:said>not read</x:said></metadata>',
    '<extension><x:anything><point x="9" y="9"/></x:anything></extension>',
  ];
  for (const splice of [
    attributeSet(document, 'urn:unit:1', 'label', 'Main'),
    inserted(document, '<point x="1" y="1"/>'),
    removed(document, 'urn:group:1'),
    replaced(document, '@13', '<text x="5" y="52">Ford</text>'),
  ]) {
    const after = applied(EVERY, splice);
    for (const part of kept) {
      assert.ok(after.includes(part), part);
    }
    assert.equal(readNvg(after).fault, undefined);
  }
});
