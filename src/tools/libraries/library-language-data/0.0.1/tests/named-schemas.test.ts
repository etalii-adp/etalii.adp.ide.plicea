/* The schema a JSON or a YAML text names (named.ts, etalii.adp spec 126, FR-037): what a text calls it, where it is
   found, and what is said where it cannot be had. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DataFinding, DataOffered } from '../asked';
import { besideAddress, heldTo, knownSchemas, schemaNamed, type SchemaReach } from '../named';
import { dataAsked, forgetFetched, type DataHost } from '../tool-asked';
import { work } from '../worker/worker';
import { standIn } from '../../../../../../test/support/stand-in';
import { nth } from '../../../../../core/platform/present';

const METER = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  type: 'object',
  properties: {
    name: { type: 'string', description: 'What the meter is called.' },
    phase: { $ref: 'parts/phase.schema.json' },
    reading: { $ref: './parts/reading.schema.json#/$defs/reading' },
  },
  required: ['name'],
  additionalProperties: false,
};
const FILES: Record<string, string> = {
  'schemas/meter.schema.json': JSON.stringify(METER),
  'schemas/parts/phase.schema.json': JSON.stringify({ enum: ['L1', 'L2', 'L3'], description: 'The phase it is on.' }),
  'schemas/parts/reading.schema.json': JSON.stringify({
    $defs: { reading: { type: 'number', minimum: 0, description: 'Its last reading, in kWh.' } },
  }),
  'schemas/broken.schema.json': '{ "type": ',
};
const KNOWN = [
  { $id: 'https://plicea.net/schemas/one.json', properties: { two: { $ref: 'two.json#/$defs/two' } } },
  { $id: 'https://plicea.net/schemas/two.json', $defs: { two: { type: 'boolean' } } },
  { $id: 'https://plicea.net/schemas/other.json' },
];
const reach = (internet: SchemaReach['internet'] = 'off'): SchemaReach => ({
  text: address => Promise.resolve(FILES[address]),
  known: KNOWN,
  internet,
  language: 'JSON language',
});

test('a JSON text names its schema in the $schema of the object it is, and a YAML text in a comment at its top', () => {
  assert.equal(schemaNamed('json', '{\n  "$schema": "./meter.schema.json",\n  "name": "a"\n}'), './meter.schema.json');
  assert.equal(
    schemaNamed('json', '{ "name": "a", "$schema": "https://example.org/s.json" }'),
    'https://example.org/s.json',
  );
  /* of an object inside it, of a text, and of nothing: no name of its own */
  assert.equal(schemaNamed('json', '{ "inner": { "$schema": "x.json" } }'), undefined);
  assert.equal(schemaNamed('json', '{ "note": "the \\"$schema\\": \\"x.json\\" key" }'), undefined);
  assert.equal(schemaNamed('json', '{ "name": "a" }'), undefined);
  assert.equal(schemaNamed('json', '{ "$schema": "" }'), undefined);
  /* while it is typed, with nothing after it yet */
  assert.equal(schemaNamed('json', '{ "$schema": "./meter.schema.json", "na'), './meter.schema.json');
  assert.equal(
    schemaNamed('yaml', '# yaml-language-server: $schema=../schemas/meter.schema.json\nname: a\n'),
    '../schemas/meter.schema.json',
  );
  assert.equal(schemaNamed('yaml', '# A meter.\n\n# $schema: meter.schema.json\nname: a\n'), 'meter.schema.json');
  assert.equal(schemaNamed('yaml', 'name: a\n# $schema: meter.schema.json\n'), undefined);
  assert.equal(schemaNamed('yaml', '# only a comment\nname: a\n'), undefined);
});

test('a name beside a file is an address of the project, and one that leads out of it is none', () => {
  assert.equal(besideAddress('data/meters/a.json', './meter.schema.json'), 'data/meters/meter.schema.json');
  assert.equal(besideAddress('data/meters/a.json', '../../schemas/meter.schema.json#/x'), 'schemas/meter.schema.json');
  assert.equal(besideAddress('data/a.json', '/schemas/meter.schema.json'), 'schemas/meter.schema.json');
  assert.equal(besideAddress('a.json', 'my%20schema.json'), 'my schema.json');
  assert.equal(besideAddress('data/a.json', '../../outside.json'), undefined);
  assert.equal(besideAddress('a.json', '..'), undefined);
});

test('a schema that comes with Plicea is taken with those it refers to, and no other', () => {
  assert.deepEqual(
    knownSchemas(KNOWN, 'https://plicea.net/schemas/one.json#')?.map(schema => (schema as { $id: string }).$id),
    ['https://plicea.net/schemas/one.json', 'https://plicea.net/schemas/two.json'],
  );
  assert.equal(knownSchemas(KNOWN, 'https://plicea.net/schemas/none.json'), undefined);
});

test('a text is held to the schema of the project it names, with the schemas that one refers to', async () => {
  const held = await heldTo('json', 'data/a.json', '{ "$schema": "../schemas/meter.schema.json" }', reach());
  assert.equal(held.unheld, undefined);
  assert.equal(held.names, '../schemas/meter.schema.json');
  assert.equal(held.schemas?.schema, 'https://project.plicea.invalid/schemas/meter.schema.json');
  assert.deepEqual(
    held.schemas.all.map(schema => (schema as { $id: string }).$id),
    [
      'https://project.plicea.invalid/schemas/meter.schema.json',
      'https://project.plicea.invalid/schemas/parts/phase.schema.json',
      'https://project.plicea.invalid/schemas/parts/reading.schema.json',
    ],
  );
  /* a YAML text names it in its comment, and the service is told no name of its own */
  const yaml = await heldTo('yaml', 'data/a.yaml', '# $schema: ../schemas/meter.schema.json\nname: a\n', reach());
  assert.equal(yaml.names, undefined);
  assert.equal(yaml.schemas?.all.length, 3);
  /* one that names none is held to none, with nothing said */
  assert.deepEqual(await heldTo('json', 'data/a.json', '{ "name": "a" }', reach()), {});
});

test('where the schema cannot be had the text is checked for its form only, and a sentence says why', async () => {
  const why = async (name: string, internet?: SchemaReach['internet']): Promise<string | undefined> => {
    const held = await heldTo('json', 'data/a.json', `{ "$schema": ${JSON.stringify(name)} }`, reach(internet));
    assert.equal(held.schemas, undefined, name);
    assert.equal(held.names, name);
    return held.unheld;
  };
  assert.match((await why('./missing.schema.json')) ?? '', /data\/missing\.schema\.json is not a file of the project/);
  assert.match((await why('../schemas/broken.schema.json')) ?? '', /schemas\/broken\.schema\.json is no JSON Schema/);
  assert.match((await why('../../outside.json')) ?? '', /outside the project/);
  assert.match((await why('http://example.org/s.json')) ?? '', /neither in the project nor at an https address/);
  assert.match(
    (await why('https://example.org/s.json')) ?? '',
    /is on the internet, and schemas are fetched from there only where that is switched on \(Settings > Tools > JSON language, Fetch schemas from the internet\), so this file is checked for its form only\.$/,
  );
  assert.match((await why('https://example.org/s.json', 'nowhere')) ?? '', /on your own computer alone/);
  assert.match(
    (await why('https://example.org/s.json', () => Promise.resolve(undefined))) ?? '',
    /could not be fetched/,
  );
  assert.match(
    (await why('https://example.org/s.json', () => Promise.resolve('[1, 2]'))) ?? '',
    /could not be fetched, or is no/,
  );
});

test('one that comes with Plicea, a draft of JSON Schema and one fetched from the internet are each held to', async () => {
  const known = await heldTo('json', 'a.json', '{ "$schema": "https://plicea.net/schemas/one.json" }', reach());
  assert.equal(known.schemas?.schema, 'https://plicea.net/schemas/one.json');
  assert.equal(known.schemas.all.length, 2);
  const draft = await heldTo('json', 'a.json', '{ "$schema": "http://json-schema.org/draft-07/schema#" }', reach());
  assert.deepEqual(draft, { schemas: { schema: 'http://json-schema.org/draft-07/schema#', all: [] } });
  const asked: string[] = [];
  const fetched = await heldTo(
    'json',
    'a.json',
    '{ "$schema": "https://example.org/schemas/s.json" }',
    reach(address => {
      asked.push(address);
      return Promise.resolve(
        address.endsWith('/s.json')
          ? JSON.stringify({
              properties: { part: { $ref: 'part.json' }, plain: { $ref: 'http://example.org/plain.json' } },
            })
          : JSON.stringify({ type: 'integer' }),
      );
    }),
  );
  /* only what is at an https address is fetched for it */
  assert.deepEqual(asked, ['https://example.org/schemas/s.json', 'https://example.org/schemas/part.json']);
  assert.equal(fetched.schemas?.all.length, 2);
});

/* asked as a language tool asks: the request is made of what the host offers, and the worker answers it */
const hostOf = (settings: Record<string, boolean> = {}, more: Partial<DataHost> = {}): DataHost => ({
  setting: key => Promise.resolve(settings[key]),
  settingsSchemas: () => KNOWN,
  text: address => Promise.resolve(FILES[address]),
  ...more,
});
const TOOL = { named: { label: 'JSON language' }, io: { anyHost: true } } as const;
const check = async (as: 'json' | 'yaml', text: string, host = hostOf()): Promise<DataFinding[]> => {
  const request = await dataAsked(
    { as, language: 'JSON language', tool: TOOL },
    'check',
    { address: `data/a.${as}`, text },
    undefined,
    host,
  );
  assert.ok(request);
  return (await work.run(request)) as DataFinding[];
};

test('a JSON file is held to the schema of the project it names: a wrong value is found, and its keys are offered and described', async () => {
  const good =
    '{\n  "$schema": "../schemas/meter.schema.json",\n  "name": "Hall",\n  "phase": "L2",\n  "reading": 12.5\n}\n';
  assert.deepEqual(await check('json', good), []);
  const wrong = await check('json', good.replace('"L2"', '"L9"').replace('12.5', '-1'));
  assert.deepEqual(
    wrong.map(one => [one.range.start.line, one.severity]),
    [
      [3, 1],
      [4, 1],
    ],
  );
  /* a broken form is found whatever the schema */
  assert.ok((await check('json', good.replace('"Hall",', '"Hall"'))).some(one => one.severity === 1));
  const request = await dataAsked(
    { as: 'json', language: 'JSON language', tool: TOOL },
    'complete',
    { address: 'data/a.json', text: '{\n  "$schema": "../schemas/meter.schema.json",\n  \n}\n' },
    { line: 2, character: 2 },
    hostOf(),
  );
  const offered = (await work.run(request)) as DataOffered[];
  assert.deepEqual(offered.map(one => one.label).sort(), ['name', 'phase', 'reading']);
  const described = (await work.run(
    await dataAsked(
      { as: 'json', language: 'JSON language', tool: TOOL },
      'describe',
      { address: 'data/a.json', text: good },
      { line: 4, character: 5 },
      hostOf(),
    ),
  )) as { contents: { value: string } } | null;
  assert.equal(described?.contents.value, 'Its last reading, in kWh.');
});

test('a YAML file is held to the schema its first comment names', async () => {
  const good = '# yaml-language-server: $schema=../schemas/meter.schema.json\nname: Hall\nphase: L2\n';
  assert.deepEqual(await check('yaml', good), []);
  const wrong = await check('yaml', good.replace('L2', 'L9') + 'colour: red\n');
  assert.deepEqual(
    wrong.map(one => one.range.start.line),
    [2, 3],
  );
});

test('a file whose schema cannot be had is checked for its form, with a remark where it names the schema', async () => {
  const found = await check('json', '{\n  "$schema": "https://example.org/s.json",\n  "anything": 1\n}\n');
  assert.equal(found.length, 1);
  assert.deepEqual([nth(found, 0).severity, nth(found, 0).code, nth(found, 0).range.start.line], [3, 'schema', 1]);
  assert.match(nth(found, 0).message, /checked for its form only\.$/);
  /* and a mistake of its form is still found */
  const broken = await check('json', '{\n  "$schema": "https://example.org/s.json",\n  "anything": \n}\n');
  assert.ok(broken.some(one => one.severity === 1));
  const yaml = await check('yaml', '# $schema: ./missing.schema.json\nname: a\n');
  assert.deepEqual(
    [nth(yaml, 0).severity, nth(yaml, 0).range.start.line, nth(yaml, 0).range.end.character],
    [3, 0, 32],
  );
});

test('a schema of the internet is fetched only where the person switched that on, and where the program may', async () => {
  forgetFetched();
  const calls: string[] = [];
  const io = (): never =>
    standIn({
      call: ({ address }: { address: string }) => {
        calls.push(address);
        return Promise.resolve({
          status: 200,
          cut: false,
          body: new TextEncoder().encode(JSON.stringify({ properties: { size: { type: 'integer' } } })),
        });
      },
    });
  const text = '{\n  "$schema": "https://example.org/size.json",\n  "size": "large"\n}\n';
  const own = { ownComputer: true, online: false, processes: true, network: true };
  /* switched off: nothing is asked of the network */
  assert.equal(nth(await check('json', text, hostOf({}, { io, offered: own })), 0).severity, 3);
  assert.deepEqual(calls, []);
  /* switched on in the online version: said, and nothing asked */
  const online = await check('json', text, hostOf({ fetchSchemas: true }, { io, offered: { ...own, online: true } }));
  assert.match(nth(online, 0).message, /on your own computer alone/);
  assert.deepEqual(calls, []);
  /* switched on, on a computer: fetched once, however often the text is checked */
  const held = await check('json', text, hostOf({ fetchSchemas: true }, { io, offered: own }));
  assert.deepEqual(
    held.map(one => [one.severity, one.range.start.line]),
    [[1, 2]],
  );
  await check('json', text, hostOf({ fetchSchemas: true }, { io, offered: own }));
  assert.deepEqual(calls, ['https://example.org/size.json']);
});

test('a JSON Schema is itself held to the draft it names', async () => {
  const found = await check(
    'json',
    '{\n  "$schema": "http://json-schema.org/draft-07/schema#",\n  "type": "strnig"\n}\n',
  );
  assert.equal(found.length, 1);
  assert.deepEqual([nth(found, 0).severity, nth(found, 0).range.start.line], [1, 2]);
});

test('a file of settings that tools read with comments in it may hold them, and another JSON file may not', async () => {
  const text = '{\n  // what is compiled\n  "include": ["src",],\n}\n';
  const of = { as: 'json', language: 'JSON language', tool: TOOL } as const;
  const found = async (address: string): Promise<DataFinding[]> =>
    (await work.run(await dataAsked(of, 'check', { address, text }, undefined, hostOf()))) as DataFinding[];
  assert.deepEqual(await found('web/tsconfig.app.json'), []);
  assert.deepEqual(await found('.vscode/settings.json'), []);
  assert.ok((await found('web/package.json')).length >= 2);
});
