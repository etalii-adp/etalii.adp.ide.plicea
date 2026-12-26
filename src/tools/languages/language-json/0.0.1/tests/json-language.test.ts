/* The JSON language as its calls answer (etalii.adp spec 126, story 5, FR-037): a file that is shown is told to
   Problems as it is typed, held to the schema of the project it names; the agent is answered what is wrong in a file
   nobody has open, what a key is for and what a place may hold; and a file whose schema is on the internet is checked
   for its form only, with one line that says why. The work of the data languages is done in the thread of the test. */
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { ToolCall } from '../../../../../core/platform/service/tool-call';
import type { ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import {
  foundSaid,
  languageDisposed,
  type LanguageCompleted,
  type LanguageDescribed,
  type LanguageStateOf,
} from '../../../../ide/ide-language/0.0.1/public';
import { heard, hostOf, until, type Heard } from '../../../../ide/ide-language/0.0.1/tests/support';
import { work } from '../../../../libraries/library-language-data/0.0.1/worker/worker';
import { settings } from '../client/tool-settings';
import { said, tool as service } from '../service/service';
import { io, named, runsOn } from '../tool';

const SCHEMA = JSON.stringify({
  type: 'object',
  properties: {
    $schema: { type: 'string' },
    name: { type: 'string', description: 'What the meter is called.' },
    phase: { enum: ['L1', 'L2', 'L3'], description: 'The phase it is on.' },
    reading: { type: 'number' },
  },
  required: ['name'],
  additionalProperties: false,
});
const GOOD = '{\n  "$schema": "./meter.schema.json",\n  "name": "Hall",\n  "phase": "L2"\n}\n';
const WRONG = '{\n  "$schema": "./meter.schema.json",\n  "name": "Hall",\n  "phase": "L9",\n  "colour": "red"\n}\n';
const BROKEN = '{\n  "name": "Hall"\n  "phase": "L2"\n}\n';
const SOURCE = 'JSON';

let root = '';
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'plicea-json-language-'));
  await writeFile(join(root, 'meter.schema.json'), SCHEMA);
  await writeFile(join(root, 'good.json'), GOOD);
  await writeFile(join(root, 'wrong.json'), WRONG);
  await writeFile(join(root, 'broken.json'), BROKEN);
});
after(async () => {
  languageDisposed(said);
  await rm(root, { recursive: true, force: true });
});

const hostWith = (to: Heard): ToolServiceHost => ({
  ...hostOf(root, to),
  settingsSchemas: () => [],
  text: async address => readFile(join(root, address), 'utf8').catch(() => undefined),
  worker: {
    ask: async <R>(tool: string, request: unknown): Promise<R> => {
      assert.equal(tool, 'library-language-data');
      return (await work.run(request)) as R;
    },
  },
});
const call = <R>(name: string, args: Record<string, unknown>, host: ToolServiceHost): Promise<R> =>
  Promise.resolve((service.calls[name] as ToolCall<Record<string, unknown>, R>).run(args, host));
type Found = Parameters<typeof foundSaid>[0];

test('it serves JSON files everywhere, with a language service that is part of Plicea', async () => {
  assert.deepEqual([...named.serves], ['.json']);
  assert.deepEqual([...runsOn], ['web', 'local']);
  assert.equal(said.program, undefined);
  assert.equal(said.builtIn?.tool, 'library-language-data');
  const state = await call<LanguageStateOf>('state', {}, hostWith(heard()));
  assert.equal(state.name, SOURCE);
  assert.equal(state.state, 'resting');
});

test('fetching a schema from the internet is a setting of the person alone, and switched off', () => {
  const fetching = settings.find(one => one.key === 'fetchSchemas');
  assert.equal(fetching?.own, true);
  assert.equal(fetching.fallback, false);
  assert.equal(fetching.kind, 'toggle');
  /* and the network is asked through ide-io alone, which the tool declares */
  assert.deepEqual(io, { anyHost: true });
});

test('a file that is shown is told to Problems as it is typed, held to the schema it names', async () => {
  const to = heard();
  const host = hostWith(to);
  await call('opened', { file: 'shown.json', text: WRONG, version: 1 }, host);
  await until(() => !!to.found.get(SOURCE)?.get('shown.json'), 'the findings');
  const found = to.found.get(SOURCE)?.get('shown.json') ?? [];
  assert.deepEqual(
    found.map(one => [one.severity, one.line]),
    [4, 5].map(line => ['error', line]),
  );
  assert.match(found[1]?.message ?? '', /colour/);
  await call('typed', { file: 'shown.json', text: GOOD, version: 2 }, host);
  await until(() => !to.found.get(SOURCE)?.get('shown.json'), 'the findings to go');
  /* a text whose form is broken is told too, whatever it names */
  await call('typed', { file: 'shown.json', text: BROKEN, version: 3 }, host);
  await until(() => !!to.found.get(SOURCE)?.get('shown.json'), 'the broken form');
  assert.equal(to.found.get(SOURCE)?.get('shown.json')?.[0]?.severity, 'error');
  await call('closed', { file: 'shown.json' }, host);
});

test('the agent is answered what is wrong in a file nobody has open', async () => {
  const host = hostWith(heard());
  const found = await call<Found>('findings', { path: 'wrong.json' }, host);
  assert.deepEqual(
    found.marks.map(one => [one.file, one.line]),
    [4, 5].map(line => ['wrong.json', line]),
  );
  assert.match(foundSaid(found), /^wrong\.json:4:\d+: error: /);
  assert.deepEqual((await call<Found>('findings', { path: 'good.json' }, host)).marks, []);
  assert.ok((await call<Found>('findings', { path: 'broken.json' }, host)).marks.length > 0);
});

test('the agent is answered what a key is for and what a place may hold', async () => {
  const host = hostWith(heard());
  const described = await call<LanguageDescribed | null>('describe', { file: 'good.json', line: 3, column: 5 }, host);
  assert.match(described?.text ?? '', /What the meter is called/);
  await writeFile(join(root, 'typing.json'), '{\n  "$schema": "./meter.schema.json",\n  "name": "Hall",\n  \n}\n');
  const completed = await call<LanguageCompleted>('complete', { file: 'typing.json', line: 4, column: 3 }, host);
  const labels = completed.items.map(one => one.label);
  assert.ok(labels.includes('phase') && labels.includes('reading'), labels.join(' '));
  assert.ok(!labels.includes('name'), labels.join(' '));
});

test('a file whose schema is on the internet is checked for its form only, with one line that says why', async () => {
  const to = heard();
  const host = hostWith(to);
  const text = GOOD.replace('./meter.schema.json', 'https://example.org/meter.schema.json').replace('L2', 'L9');
  await call('opened', { file: 'far.json', text, version: 1 }, host);
  await until(() => !!to.found.get(SOURCE)?.get('far.json'), 'the remark');
  const found = to.found.get(SOURCE)?.get('far.json') ?? [];
  assert.equal(found.length, 1);
  assert.equal(found[0]?.severity, 'remark');
  assert.match(
    found[0].message,
    /Settings > Tools > JSON language, Fetch schemas from the internet\), so this file is checked for its form only\.$/,
  );
  await call('closed', { file: 'far.json' }, host);
});
