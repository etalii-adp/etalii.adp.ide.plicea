/* The data languages (data.ts, yaml.ts, etalii.adp spec 126 FR-034, FR-037): a JSON and a YAML text held to a schema
   give the findings expected of them at their places (a wrong type, a value that is not allowed, a key that is not
   known, a key that is missing, a broken form), a place is offered the keys its mapping lacks and the values its key
   allows as text of the language, and a key answers what its schema says it is for. The schema refers to a second
   one, as the settings of a tool refer to what all tools share. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DataFinding, DataSchemas } from '../asked';
import { checked, completed, described } from '../data';
import { work } from '../worker/worker';

const SHARED = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: 'https://example.test/schemas/shared.json',
  $defs: {
    colour: { description: 'The colour it is drawn in.', enum: ['blue', 'green', 'red'] },
    part: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'What the part is known by.' },
        size: { type: 'integer', minimum: 1, description: 'How large it is.' },
      },
      required: ['id'],
      unevaluatedProperties: false,
    },
  },
};
const THING = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: 'https://example.test/schemas/things/thing.json',
  title: 'Thing',
  type: 'object',
  properties: {
    kind: { const: 'thing', description: 'What it is.' },
    name: { type: 'string', description: 'What a person calls it.' },
    colour: { $ref: '../shared.json#/$defs/colour' },
    shown: { type: 'boolean', description: 'Whether it shows.' },
    parts: { type: 'array', items: { $ref: '../shared.json#/$defs/part' } },
    inner: {
      type: 'object',
      description: 'What it holds inside.',
      properties: { depth: { type: 'integer' }, colour: { $ref: '../shared.json#/$defs/colour' } },
    },
  },
  required: ['kind', 'name'],
  unevaluatedProperties: false,
};
const schemas: DataSchemas = { schema: THING.$id, all: [THING, SHARED] };

/* a finding as a line of the test reads it: its place from 1, and what it says */
const said = (found: readonly DataFinding[]): string[] =>
  found.map(one => `${one.range.start.line + 1}:${one.range.start.character + 1} ${one.message}`).sort();

const YAML_GOOD = 'kind: thing\nname: "First"\ncolour: green\nshown: true\nparts:\n  - { id: a, size: 2 }\n  - id: b\n';
const YAML_BROKEN =
  'kind: other\nname: 5\ncolour: pink\nextra: true\nparts:\n  - { size: 0 }\n  - { id: b, more: 1 }\n';

test('a YAML text that keeps to its schema has no finding, also through a reference to another schema', async () => {
  assert.deepEqual(await checked({ as: 'yaml', text: YAML_GOOD, schemas }), []);
});

test('a YAML text is told a wrong type, a value and a key that are not allowed and a key that is missing, each at its place', async () => {
  const found = await checked({ as: 'yaml', text: YAML_BROKEN, schemas });
  assert.deepEqual(said(found), [
    '1:7 Value must be "thing".',
    '2:7 Incorrect type. Expected "string".',
    '3:9 Value is not accepted. Valid values: "blue", "green", "red".',
    '4:1 Property extra is not allowed.',
    '6:13 Value is below the minimum of 1.',
    '6:5 Missing property "id".',
    '7:14 Property more is not allowed.',
  ]);
  assert.ok(found.every(one => one.severity === 1));
  /* a key that is missing at the top is told at the start of the text */
  assert.deepEqual(said(await checked({ as: 'yaml', text: 'kind: thing\n', schemas })), [
    '1:1 Missing property "name".',
  ]);
});

test('a YAML text whose form is broken is told that, where it is, and is not held to the schema', async () => {
  const found = await checked({ as: 'yaml', text: 'kind: thing\nname: "First\ncolour: pink\n', schemas });
  assert.equal(found.length, 1);
  assert.equal(found[0]?.code, 'form');
  /* a quote that is not closed is noticed where the text ends */
  assert.equal(found[0]?.range.start.line, 3);
  assert.match(found[0]?.message ?? '', /quote|Missing closing/i);
  /* a key written twice is a mistake of the form too */
  const twice = await checked({ as: 'yaml', text: 'kind: thing\nname: a\nname: b\n', schemas });
  assert.match(twice[0]?.message ?? '', /unique/i);
  /* with no schema only the form is checked */
  assert.deepEqual(await checked({ as: 'yaml', text: YAML_BROKEN }), []);
});

test('a JSON text is held to the same schema, and told a broken form', async () => {
  const good = '{\n  "kind": "thing",\n  "name": "First",\n  "parts": [{ "id": "a" }]\n}\n';
  assert.deepEqual(await checked({ as: 'json', text: good, schemas }), []);
  const broken = '{\n  "kind": "thing",\n  "name": 5,\n  "extra": 1,\n}\n';
  assert.deepEqual(said(await checked({ as: 'json', text: broken, schemas })), [
    '3:11 Incorrect type. Expected "string".',
    '4:13 Trailing comma',
    '4:3 Property extra is not allowed.',
  ]);
});

test('a place of a YAML text is offered the keys its mapping lacks, as text of the language', async () => {
  const text = 'kind: thing\nname: "First"\n\n';
  const offered = await completed({ as: 'yaml', text, schemas, position: { line: 2, character: 0 } });
  assert.deepEqual(
    offered.map(one => one.label),
    ['colour', 'shown', 'parts', 'inner'],
  );
  const colour = offered[0];
  assert.equal(colour?.kind, 10);
  assert.equal(colour?.documentation, 'The colour it is drawn in.');
  assert.deepEqual(colour?.textEdit, {
    range: { start: { line: 2, character: 0 }, end: { line: 2, character: 0 } },
    newText: 'colour: ',
  });
  /* half a word is taken as what is being typed: it is replaced, and is no mistake of the form */
  const typed = await completed({
    as: 'yaml',
    text: 'kind: thing\nname: "First"\nco\nshown: true\n',
    schemas,
    position: { line: 2, character: 2 },
  });
  assert.deepEqual(
    typed.map(one => one.label),
    ['colour', 'parts', 'inner'],
  );
  assert.deepEqual(typed[0]?.textEdit.range, { start: { line: 2, character: 0 }, end: { line: 2, character: 2 } });
  /* in a text with nothing written yet: the keys of the schema itself */
  const empty = await completed({ as: 'yaml', text: '', schemas, position: { line: 0, character: 0 } });
  assert.deepEqual(
    empty.map(one => one.label),
    ['kind', 'name', 'colour', 'shown', 'parts', 'inner'],
  );
});

test('a mapping under a key is offered its own keys, where it is begun and where it has some', async () => {
  const begun = await completed({
    as: 'yaml',
    text: 'kind: thing\nname: a\ninner:\n  \n',
    schemas,
    position: { line: 3, character: 2 },
  });
  assert.deepEqual(
    begun.map(one => one.label),
    ['depth', 'colour'],
  );
  const some = await completed({
    as: 'yaml',
    text: 'kind: thing\nname: a\ninner:\n  depth: 2\n  \n',
    schemas,
    position: { line: 4, character: 2 },
  });
  assert.deepEqual(
    some.map(one => one.label),
    ['colour'],
  );
  /* and a part of a list, after its dash */
  const part = await completed({
    as: 'yaml',
    text: 'kind: thing\nname: a\nparts:\n  - id: a\n    \n',
    schemas,
    position: { line: 4, character: 4 },
  });
  assert.deepEqual(
    part.map(one => one.label),
    ['size'],
  );
});

test('after a key a YAML text is offered the values the key allows', async () => {
  const colours = await completed({
    as: 'yaml',
    text: 'kind: thing\nname: a\ncolour: \n',
    schemas,
    position: { line: 2, character: 8 },
  });
  assert.deepEqual(
    colours.map(one => [one.label, one.kind, one.textEdit.newText]),
    [
      ['blue', 12, 'blue'],
      ['green', 12, 'green'],
      ['red', 12, 'red'],
    ],
  );
  const shown = await completed({
    as: 'yaml',
    text: 'kind: thing\nname: a\nshown: t\n',
    schemas,
    position: { line: 2, character: 8 },
  });
  assert.deepEqual(
    shown.map(one => one.label),
    ['true', 'false'],
  );
  assert.deepEqual(shown[0]?.textEdit.range, { start: { line: 2, character: 7 }, end: { line: 2, character: 8 } });
  const kind = await completed({ as: 'yaml', text: 'kind: \n', schemas, position: { line: 0, character: 6 } });
  assert.deepEqual(
    kind.map(one => one.label),
    ['thing'],
  );
  /* with no schema nothing is offered */
  assert.deepEqual(await completed({ as: 'yaml', text: 'kind: \n', position: { line: 0, character: 6 } }), []);
});

test('a JSON text is offered keys and values in its own writing, as plain text', async () => {
  const keys = await completed({
    as: 'json',
    text: '{\n  "kind": "thing",\n  \n}\n',
    schemas,
    position: { line: 2, character: 2 },
  });
  assert.ok(keys.some(one => one.label === 'name'));
  assert.ok(!keys.some(one => one.label === 'kind'));
  for (const one of keys) {
    assert.doesNotMatch(one.textEdit.newText, /\$\{|\$\d/, 'no snippet is left in what is put in');
  }
  const values = await completed({
    as: 'json',
    text: '{\n  "kind": "thing",\n  "colour": \n}\n',
    schemas,
    position: { line: 2, character: 12 },
  });
  assert.deepEqual(values.map(one => one.label).sort(), ['"blue"', '"green"', '"red"']);
});

test('a key answers what its schema says it is for, in YAML and in JSON', async () => {
  const yaml = await described({ as: 'yaml', text: YAML_GOOD, schemas, position: { line: 1, character: 1 } });
  assert.equal(yaml?.contents.value, 'What a person calls it.');
  assert.deepEqual(yaml?.range, { start: { line: 1, character: 0 }, end: { line: 1, character: 4 } });
  const referred = await described({ as: 'yaml', text: YAML_GOOD, schemas, position: { line: 2, character: 2 } });
  assert.equal(referred?.contents.value, 'The colour it is drawn in.');
  const json = await described({
    as: 'json',
    text: '{ "kind": "thing", "name": "First" }',
    schemas,
    position: { line: 0, character: 21 },
  });
  assert.equal(json?.contents.value, 'What a person calls it.');
  assert.equal(await described({ as: 'yaml', text: YAML_GOOD, position: { line: 1, character: 1 } }), null);
  assert.equal(
    await described({ as: 'yaml', text: '# only a comment\n', schemas, position: { line: 0, character: 3 } }),
    null,
  );
});

test('a schema that changes under its $id is read again, and texts are held to the one they name', async () => {
  const loose = { ...THING, properties: { ...THING.properties, extra: { type: 'boolean' } } };
  assert.deepEqual(
    await checked({
      as: 'yaml',
      text: 'kind: thing\nname: a\nextra: true\n',
      schemas: { schema: THING.$id, all: [loose, SHARED] },
    }),
    [],
  );
  assert.equal((await checked({ as: 'yaml', text: 'kind: thing\nname: a\nextra: true\n', schemas })).length, 1);
});

test('the worker answers what it is asked, and refuses what it does not know', async () => {
  const found = (await work.run({ do: 'check', as: 'yaml', text: YAML_BROKEN, schemas })) as DataFinding[];
  assert.equal(found.length, 7);
  assert.deepEqual(JSON.parse(JSON.stringify(found)), found, 'what it answers is plain data');
  assert.throws(() => work.run({ do: 'run', as: 'yaml', text: '' }), /do not answer/);
  assert.throws(() => work.run({ do: 'check', as: 'toml', text: '' }), /do not answer/);
  assert.throws(() => work.run(null), /do not answer/);
});

test('nothing the worker is made of makes code of a text, which the page policy of the online version forbids', async () => {
  const { readdir, readFile } = await import('node:fs/promises');
  const { join } = await import('node:path');
  /* the modules the bundle of the worker takes of each package, as the packages say them for a browser */
  const folders = [
    'node_modules/vscode-json-languageservice/lib/esm',
    'node_modules/jsonc-parser/lib/esm',
    'node_modules/vscode-uri/lib/esm',
    'node_modules/vscode-languageserver-types/lib/esm',
    'node_modules/vscode-languageserver-textdocument/lib/esm',
    'node_modules/@vscode/l10n/dist',
    'node_modules/yaml/browser/dist',
  ];
  let read = 0;
  for (const folder of folders) {
    for (const name of await readdir(folder, { recursive: true })) {
      if (!/\.m?js$/.test(name)) {
        continue;
      }
      read++;
      const text = await readFile(join(folder, name), 'utf8');
      assert.doesNotMatch(text, /\beval\s*\(|\bnew\s+Function\s*\(/, join(folder, name));
    }
  }
  assert.ok(read > 30, 'the modules were read');
});
