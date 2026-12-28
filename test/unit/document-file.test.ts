/* A document that is an .adp of its own (project-format.md, section 11; spec 100, FR-002): what identifies it is read,
   written and stamped alike for every kind that is kept that way, and the rest of its file by the form of the kind
   the file names. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDocument, readDocument, stampDocument, writeDocument } from '../../src/core/loader/documents';

const ID = '5v0e2a6k1m9q3s7u4w8y0b2d4';
const KIND = 'adp/knowledge-scribbles@0.0.1';
const TABLE_KIND = 'adp/knowledge-designer@0.0.1';
const HEAD = `id: ${ID}\nname: "Platform sketch"\nkind: ${KIND}\n`;
const STROKE = `  - { id: p0f6y3ua2s, type: stroke, order: 4, x: 92, y: 150, width: 131.5, height: 9.2, pen: marker, colour: yellow, points: [0, 4.1, 22.5, 0, 61, 9.2, 98.4, 2, 131.5, 5.5] }`;
const EXAMPLE = `${HEAD}objects:\n${STROKE}\n`;
const TABLE = `id: ${ID}\nname: "Risks"\nkind: ${TABLE_KIND}\nproperties:\n  - { id: name, name: "Name", type: text, title: true }\nviews:\n  - { id: all, name: "All" }\n`;
const linesOf = (source: string): string[] => source.split('\n');

test('a document that is an .adp is read, stamped and started by the kind its file names', () => {
  const got = readDocument(EXAMPLE);
  assert.ok(!('error' in got) && 'objects' in got.document, 'a file that names Scribbles reads as a drawing');
  const table = readDocument(TABLE);
  assert.ok(
    !('error' in table) && 'properties' in table.document,
    'a file that names the knowledge table reads as a table',
  );
  assert.match(
    (readDocument(EXAMPLE.replace(KIND, TABLE_KIND)) as { error: string }).error,
    /key "objects"/,
    'and a drawing under the name of a table does not read',
  );
  assert.match(
    (readDocument(EXAMPLE.replace(KIND, `"${KIND}"`)) as { error?: string }).error ?? '',
    /^$/,
    'a kind between quotes is the same kind',
  );

  const stamped = stampDocument(EXAMPLE, { id: 'other', name: 'Sketch', kind: KIND, icon: 'pen', colour: 'red' });
  assert.deepEqual(linesOf(stamped).slice(0, 5), [
    'id: other',
    'name: "Sketch"',
    `kind: ${KIND}`,
    'icon: pen',
    'colour: red',
  ]);
  assert.equal(stampDocument(stamped, { id: ID, name: 'Platform sketch', kind: KIND }), EXAMPLE);
  assert.equal(
    stampDocument('id: [\n', { id: ID, name: 'Sketch', kind: KIND }),
    'id: [\n',
    'a text that cannot be read is left as it is',
  );

  assert.deepEqual(emptyDocument(KIND), { objects: [] });
  assert.equal(writeDocument({ header: [], id: ID, name: 'Platform sketch', kind: KIND }, emptyDocument(KIND)), HEAD);
  assert.deepEqual(emptyDocument(TABLE_KIND), { properties: [], views: [], rows: [] });
});

test('what identifies a document is kept the same way by every kind: the comment before the first key, its icon and its colour', () => {
  for (const [name, source, kind] of [
    ['a drawing', EXAMPLE, KIND],
    ['a table', TABLE, TABLE_KIND],
  ] as const) {
    const commented = `# drawn at the workshop\n# of 3 December\n${source}`;
    const read = readDocument(commented);
    assert.ok(!('error' in read), name);
    assert.deepEqual(read.identity, {
      header: ['# drawn at the workshop', '# of 3 December'],
      id: ID,
      name: name === 'a table' ? 'Risks' : 'Platform sketch',
      kind,
    });
    assert.equal(writeDocument(read.identity, read.document), commented, `${name} is written as it was read`);
    const stamped = stampDocument(commented, { id: ID, name: 'Renamed', kind, icon: 'star', colour: 'teal' });
    assert.deepEqual(linesOf(stamped).slice(0, 7), [
      '# drawn at the workshop',
      '# of 3 December',
      `id: ${ID}`,
      'name: "Renamed"',
      `kind: ${kind}`,
      'icon: star',
      'colour: teal',
    ]);
    assert.deepEqual(
      linesOf(stamped).slice(7),
      linesOf(commented).slice(5),
      `${name}: nothing else of the file changes`,
    );
    /* an icon and a colour that are given up are no longer written */
    assert.equal(
      stampDocument(stamped, { id: ID, name: name === 'a table' ? 'Risks' : 'Platform sketch', kind }),
      commented,
      name,
    );
  }
});

test('a file that names a kind that is not kept this way is read in the form every such file had first, which says what it does not know', () => {
  const other = readDocument(EXAMPLE.replace(KIND, 'adp/knowledge-mind-map@0.0.1'));
  assert.ok('error' in other);
  assert.match(other.error, /key "objects"/);
  /* a file that names no kind at all is read that way too, and is not read */
  assert.ok('error' in readDocument(`id: ${ID}\nname: "Nameless"\n`));
});
