/* The file of a document that is YAML (src/core/disk/yaml-document.ts; project-format.md, section 19): what is written
   is read back as it was, one entry to a line, and what was JSON before is still read. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yamlForm } from '../../src/core/disk/yaml-document';
import { standIn } from '../support/stand-in';

interface Doc {
  version?: number;
  title?: string;
  nodes: Array<Record<string, unknown> | unknown[]>;
  places?: Record<string, unknown>;
}
const own = yamlForm<Doc>({ identified: true, empty: () => ({ nodes: [] }) });
const plain = yamlForm<Doc>({ identified: false, empty: () => ({ nodes: [] }) });
const DOC: Doc = {
  version: 1,
  title: 'yes: "no" # not a comment',
  nodes: [
    { id: '1234567890123456789012345', name: 'true', value: 1.5e-7, tags: ['a, b', '- c', ''], none: null },
    { id: '1e5', name: 'Two\nlines \u2028 and a tab\t', nested: { on: false, list: [], map: {} }, sign: '-' },
    ['a', 'feeds', '0x1f'],
  ],
  places: { '10': { x: -3, y: 0 }, 'with space': { x: 1, y: 2 } },
};
const IDENTITY = { header: ['# kept'], id: 'a1', name: 'On: a "name"', kind: 'adp/some-kind@0.0.1', colour: 'teal' };

test('a document is read back as it was, with each entry on a line of its own', () => {
  const text = plain.text.write(DOC);
  assert.deepEqual(plain.text.read(text), DOC);
  assert.equal(text.split('\n').filter(line => line.startsWith('  - ')).length, DOC.nodes.length);
  assert.equal(plain.text.write(plain.text.read(text) as Doc), text);
  assert.equal(plain.text.write({ nodes: [] }), 'nodes: []\n');
  assert.deepEqual(plain.text.read(plain.text.write(standIn<Doc>())), {});
});

test('an .adp says what the document is, and keeps it when the document is written', () => {
  const text = own.write(IDENTITY, DOC);
  const read = own.read(text);
  assert.ok(!('error' in read));
  assert.deepEqual(read, { identity: IDENTITY, document: DOC });
  assert.deepEqual(own.text.read(text), DOC, 'what identifies it is no part of the document');
  const changed = own.text.write({ nodes: [{ id: 'n' }] }, text);
  assert.deepEqual(own.read(changed), { identity: IDENTITY, document: { nodes: [{ id: 'n' }] } });
});

test('what was JSON before is read, and is written as the name of its file says', () => {
  const json = JSON.stringify(DOC, null, 2) + '\n';
  assert.deepEqual(plain.text.read(json), DOC);
  assert.equal(plain.text.write(DOC, json), plain.text.write(DOC), 'a file with an ending of its own becomes YAML');
  assert.deepEqual(own.text.read(json), DOC);
  assert.equal(own.text.write(DOC, json), json, 'a .org.json says nothing of itself, and stays JSON');
  assert.deepEqual(own.read(json), { error: 'The file does not say its id.' });
});

test('a list that is in the file twice, as a merge leaves it, is read as one', () => {
  assert.deepEqual(plain.text.read('nodes: []\nnodes:\n  - { id: a }\nnodes:\n  - { id: b }\n'), {
    nodes: [{ id: 'a' }, { id: 'b' }],
  });
  assert.throws(() => plain.text.read('version: 1\nversion: 2\n'), /"version" is in the file twice/);
});

test('a file that is no document says why', () => {
  assert.throws(() => plain.text.read('nodes: [1, 2'), /It is not YAML/);
  assert.throws(() => plain.text.read('only words'), /It is not a document/);
  assert.throws(() => plain.text.read('{ "nodes": [ '), /It is not YAML/);
  const read = own.read('id: a\nname: b\nnodes: []\n');
  assert.deepEqual(read, { error: 'The file does not say its kind.' });
});

test('a section of a form has each of its settings on a line of its own, so that two people can each change one', () => {
  const form = yamlForm<{ sections: unknown[] }>({ identified: false, empty: () => ({ sections: [] }) });
  const doc = {
    sections: [
      [
        'Connection',
        [
          ['Type', 'sel', 'SFTP batch'],
          ['Uses', 'chips', ['a', 'b']],
          ['On', 'tog', false],
        ],
      ],
      ['Empty', []],
    ],
  };
  const text = form.text.write(doc);
  assert.equal(
    text,
    [
      'sections:',
      '  - - Connection',
      '    - - [Type, sel, "SFTP batch"]',
      '      - [Uses, chips, [a, b]]',
      '      - ["On", tog, false]',
      '  - [Empty, []]',
      '',
    ].join('\n'),
  );
  assert.deepEqual(form.text.read(text), doc);
  assert.deepEqual(form.text.read(JSON.stringify(doc, null, 2)), doc, 'what was JSON before is still read');
});
