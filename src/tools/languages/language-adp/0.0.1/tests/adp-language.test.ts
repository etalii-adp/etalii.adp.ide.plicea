/* The ADP settings language as its calls answer (etalii.adp spec 126, story 3, FR-042): a file that is shown is told
   to Problems as it is typed, found by "ADP settings"; the agent is answered what is wrong in a file nobody has open,
   what a key is for and what a place may hold; and a file that names no kind is left alone. The work of the data
   languages is done in the thread of the test. */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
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
import { said, tool as service } from '../service/service';
import { named } from '../tool';
import { settingsSchemas } from './support';

const TIMELINE = 'id: 254ll6xynbjob57rdy600pnw4\nname: "Plan"\nkind: adp/knowledge-timeline@0.0.1\nfile: plan.tml\n';
const WRONG = `${TIMELINE.replace('plan.tml', 'plan.txt')}colourful: true\n`;

let root = '';
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'plicea-adp-language-'));
  await mkdir(join(root, 'plans'));
  await writeFile(join(root, 'plans/plan.adp'), WRONG);
  await writeFile(join(root, 'plans/fine.adp'), TIMELINE);
  await writeFile(join(root, 'graph.adp'), 'types:\n  - { name: Region }\n');
});
after(async () => {
  languageDisposed(said);
  await rm(root, { recursive: true, force: true });
});

const hostWith = (to: Heard): ToolServiceHost => ({
  ...hostOf(root, to),
  settingsSchemas,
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

test('it serves .adp files, with a language service that is part of Plicea', async () => {
  assert.deepEqual([...named.serves], ['.adp']);
  assert.equal(said.program, undefined);
  assert.equal(said.builtIn?.tool, 'library-language-data');
  const state = await call<LanguageStateOf>('state', {}, hostWith(heard()));
  assert.equal(state.name, 'ADP settings');
  assert.equal(state.state, 'resting');
});

test('an .adp that is shown is told to Problems as it is typed', async () => {
  const to = heard();
  const host = hostWith(to);
  await call('opened', { file: 'shown.adp', text: WRONG, version: 1 }, host);
  await until(() => !!to.found.get('ADP settings')?.get('shown.adp'), 'the findings');
  const found = to.found.get('ADP settings')?.get('shown.adp') ?? [];
  assert.deepEqual(
    found.map(one => [one.severity, one.line]),
    [
      ['error', 4],
      ['error', 5],
    ],
  );
  assert.match(found[1]?.message ?? '', /colourful/);
  await call('typed', { file: 'shown.adp', text: TIMELINE, version: 2 }, host);
  await until(() => !to.found.get('ADP settings')?.get('shown.adp'), 'the findings to go');
  await call('closed', { file: 'shown.adp' }, host);
});

test('the agent is answered what is wrong in a file nobody has open', async () => {
  const host = hostWith(heard());
  const found = await call<Found>('findings', { path: 'plans/plan.adp' }, host);
  assert.equal(found.state.state, 'running');
  assert.deepEqual(
    found.marks.map(one => [one.file, one.line]),
    [
      ['plans/plan.adp', 4],
      ['plans/plan.adp', 5],
    ],
  );
  const text = foundSaid(found);
  assert.match(text, /^plans\/plan\.adp:4:\d+: error: /);
  assert.match(text, /colourful/);
  /* a file with nothing wrong, and what was found under a folder before */
  assert.deepEqual((await call<Found>('findings', { path: 'plans/fine.adp' }, host)).marks, []);
  assert.equal((await call<Found>('findings', { path: 'plans' }, host)).marks.length, 2);
  /* a file that names no kind is held to nothing */
  assert.deepEqual((await call<Found>('findings', { path: 'graph.adp' }, host)).marks, []);
});

test('the agent is answered what a key is for and what a place may hold, of a file nobody has open', async () => {
  const host = hostWith(heard());
  const described = await call<LanguageDescribed | null>(
    'describe',
    { file: 'plans/fine.adp', line: 4, column: 2 },
    host,
  );
  assert.match(described?.text ?? '', /The name of its file/);
  const completed = await call<LanguageCompleted>('complete', { file: 'plans/fine.adp', line: 5, column: 1 }, host);
  const labels = completed.items.map(one => one.label);
  assert.ok(labels.includes('icon'), labels.join(' '));
  assert.equal(await call('describe', { file: 'graph.adp', line: 1, column: 2 }, host), null);
});
