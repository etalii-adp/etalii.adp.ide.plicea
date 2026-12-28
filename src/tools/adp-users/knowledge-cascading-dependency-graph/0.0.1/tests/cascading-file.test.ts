/* The file of a cascading dependency graph (project-format.md, section 17): its lines read by the Lark grammar of
   disk/grammar.ts and checked by disk/disk.ts, written back in the one form, and what makes it a file that cannot be
   read, said with its line; and what the service finds wrong in a file it reads. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from 'yaml';
import Ajv2020 from 'ajv/dist/2020.js';
import { form, readCascading, writeCascading } from '../disk/disk';
import { newExampleFile } from '../disk/starter';
import { checks } from '../service/checks/checks';
import { nth } from '../../../../../core/platform/present';

const KIND = 'adp/knowledge-cascading-dependency-graph@0.0.1';
const HEAD = `id: 5v0e2a6k1m9q3s7u4w8y0b2d4\nname: "Power grid"\nkind: ${KIND}\n`;
const EXAMPLE =
  HEAD +
  [
    'elements:',
    '  - { id: power, name: "Power supply", x: 0, y: 0, knockout: 25, critical: true }',
    '  - { id: cooling, name: "Cooling", x: 0, y: 200, knockout: 25 }',
    '  - { id: dc, name: "Data centre", x: 260, y: 100.5, knockout: 50, warning: 75 }',
    'dependencies:',
    '  - { id: d1, from: power, to: dc }',
    '  - { id: d2, from: cooling, to: dc }',
  ].join('\n') +
  '\n';

const readOk = (text: string) => {
  const read = readCascading(text);
  assert.ok(!('error' in read), 'error' in read ? read.error : '');
  return read;
};
const errorOf = (text: string): string => {
  const read = readCascading(text);
  assert.ok('error' in read, 'it is read');
  return read.error;
};

test('a graph is read from its file and written back as the same text', () => {
  const read = readOk(EXAMPLE);
  assert.equal(read.identity.name, 'Power grid');
  assert.equal(read.graph.elements.length, 3);
  assert.deepEqual(read.graph.elements[2], {
    id: 'dc',
    name: 'Data centre',
    x: 260,
    y: 100.5,
    knockout: 50,
    warning: 75,
  });
  assert.equal(nth(read.graph.elements, 0).critical, true);
  assert.deepEqual(read.graph.dependencies[1], { id: 'd2', from: 'cooling', to: 'dc' });
  assert.equal(writeCascading(read.identity, read.graph), EXAMPLE);
});

test('the file is YAML, and the settings schema of the tool allows it', () => {
  const folder = 'src/tools/adp-users';
  const json = (path: string): object => JSON.parse(readFileSync(`${folder}/${path}`, 'utf8')) as object;
  const ajv = new Ajv2020({ allErrors: true, strictTypes: true });
  ajv.addSchema(JSON.parse(readFileSync('src/tools/tools-settings-common-schema.json', 'utf8')) as object);
  const allows = ajv.compile(json('knowledge-cascading-dependency-graph/0.0.1/settings-schema.json'));
  assert.ok(allows(parse(EXAMPLE)), JSON.stringify(allows.errors));
  assert.ok(!allows(parse(EXAMPLE.replace('knockout: 50', 'knockout: 150'))));
});

test('a file written by hand is read: comments, blank lines, plain and single-quoted texts, no knockout', () => {
  const read = readOk(
    `# The grid of the north\n${HEAD}\nelements:   # the parts\n  - { id: a, name: Power supply, x: -10, y: 0 }\n  - {id: b,name: 'It''s cool',x: 5,y: 6, critical: false}\n`,
  );
  assert.deepEqual(read.identity.header, ['# The grid of the north']);
  assert.deepEqual(read.graph.elements[0], { id: 'a', name: 'Power supply', x: -10, y: 0, knockout: 25 });
  assert.deepEqual(read.graph.elements[1], { id: 'b', name: "It's cool", x: 5, y: 6, knockout: 25 });
  assert.match(form.write(read.identity, read.graph), /^# The grid of the north\nid: /);
});

test('a file that is not of the grammar, or holds what the tool does not read, is refused with its line', () => {
  assert.match(errorOf(HEAD + 'elements:\n  - id: a\n'), /^Line 5, column 5: "id" is not expected here/);
  assert.match(errorOf(HEAD + 'elements:\n  - { id: a name: "x" }\n'), /^Line 5, column/);
  assert.match(errorOf(HEAD + 'elements:\n  - { id: a, name: "x", x: 1 }\n'), /^Line 5: An element has no y\./);
  assert.match(
    errorOf(HEAD + 'elements:\n  - { id: a, name: "x", x: 1, y: 2, knockout: 120 }\n'),
    /^Line 5: Its knockout is 120, and is a whole number from 0 to 100\./,
  );
  assert.match(
    errorOf(HEAD + 'elements:\n  - { id: a, name: "x", x: 1, y: 2, critical: yes }\n'),
    /Its critical is "yes", and is true or false/,
  );
  assert.match(
    errorOf(HEAD + 'elements:\n  - { id: a, name: "x", x: one, y: 2 }\n'),
    /Its x is "one", and is a number/,
  );
  assert.match(
    errorOf(HEAD + 'elements:\n  - { id: a, name: "x", x: 1, y: 2, colour: red }\n'),
    /has the key "colour"/,
  );
  assert.match(errorOf(HEAD + '  - { id: d, from: a, to: b }\n'), /^Line 4: An entry belongs under/);
  assert.match(errorOf(HEAD + 'rows:\n'), /"rows" is not a key of the file/);
  assert.match(errorOf(HEAD + 'name: "Again"\n'), /"name" is in the file twice/);
  assert.match(
    errorOf('id: x\nname: "y"\nkind: adp/knowledge-scribbles@0.0.1\n'),
    /The kind is "adp\/knowledge-scribbles@0\.0\.1"/,
  );
  assert.match(errorOf('name: "y"\n'), /The file has no id/);
  assert.match(errorOf(HEAD + 'dependencies:\n  - { id: d, from: a, to: "b c" }\n'), /Its to is "b c"/);
});

test('a list twice, as a union merge of git leaves it, is read as one', () => {
  const read = readOk(
    HEAD +
      'elements:\n  - { id: a, name: "A", x: 0, y: 0, knockout: 25 }\nelements:\n  - { id: b, name: "B", x: 0, y: 0, knockout: 25 }\n',
  );
  assert.deepEqual(
    read.graph.elements.map(one => one.id),
    ['a', 'b'],
  );
});

test('a new graph starts with the example, which is written and read again as itself', () => {
  const identity = { header: [], id: '5v0e2a6k1m9q3s7u4w8y0b2d4', name: 'New', kind: KIND };
  const graph = newExampleFile();
  const text = writeCascading(identity, graph);
  assert.deepEqual(readOk(text).graph, graph);
  assert.equal(writeCascading(identity, form.empty()), HEAD.replace('Power grid', 'New'));
});

test('the service lists what is wrong in a graph it reads, and a file it cannot read', async () => {
  const text =
    HEAD +
    'elements:\n  - { id: a, name: "A", x: 0, y: 0, knockout: 50, warning: 40 }\n  - { id: a, name: "B", x: 0, y: 0, knockout: 25 }\ndependencies:\n  - { id: d1, from: a, to: gone }\n  - { id: d2, from: a, to: a }\n';
  const found = await checks({ text });
  assert.equal(found.length, 4, found.join('\n'));
  assert.ok(found.some(one => one.includes('declared more than once')));
  assert.ok(found.some(one => one.includes('no element with that id')));
  assert.ok(found.some(one => one.includes('depend on itself')));
  assert.ok(found.some(one => one.includes('never yellow')));
  assert.deepEqual(await checks({ text: HEAD + 'elements:\n  - nope\n' }), [errorOf(HEAD + 'elements:\n  - nope\n')]);
});
