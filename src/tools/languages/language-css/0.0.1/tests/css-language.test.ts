/* The CSS language as its calls answer (etalii.adp spec 126, story 5): a file that is shown is told to Problems as it
   is typed; the agent is answered what is wrong in a file nobody has open, what a property is for and what a place may
   hold. The work of its worker is done in the thread of the test. */
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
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
import { said, tool as service } from '../service/service';
import { named, needs, runsOn } from '../tool';
import { work } from '../worker/worker';

const GOOD = '.meter {\n  color: red;\n  display: flex;\n}\n';
const WRONG = '.meter {\n  colr: red;\n  display: ;\n}\n';

let root = '';
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'plicea-css-language-'));
  await writeFile(join(root, 'good.css'), GOOD);
  await writeFile(join(root, 'wrong.css'), WRONG);
  await writeFile(join(root, 'typing.css'), '.meter {\n  display: fl\n}\n');
});
after(async () => {
  languageDisposed(said);
  await rm(root, { recursive: true, force: true });
});

const hostWith = (to: Heard): ToolServiceHost => ({
  ...hostOf(root, to),
  worker: {
    ask: async <R>(tool: string, request: unknown): Promise<R> => {
      assert.equal(tool, 'language-css');
      return (await work.run(request)) as R;
    },
  },
});
const call = <R>(name: string, args: Record<string, unknown>, host: ToolServiceHost): Promise<R> =>
  Promise.resolve((service.calls[name] as ToolCall<Record<string, unknown>, R>).run(args, host));
type Found = Parameters<typeof foundSaid>[0];

test('it serves CSS files everywhere, with a language service that is part of Plicea and its own', async () => {
  assert.deepEqual([...named.serves], ['.css']);
  assert.deepEqual([...runsOn], ['web', 'local']);
  assert.deepEqual(
    needs.map(need => need.tool),
    ['ide-language', 'library-color-schemes'],
  );
  assert.equal(said.program, undefined);
  assert.equal(said.builtIn?.tool, 'language-css');
  const state = await call<LanguageStateOf>('state', {}, hostWith(heard()));
  assert.equal(state.name, 'CSS');
  assert.equal(state.state, 'resting');
});

test('a CSS file that is shown is told to Problems as it is typed', async () => {
  const to = heard();
  const host = hostWith(to);
  await call('opened', { file: 'shown.css', text: WRONG, version: 1 }, host);
  await until(() => !!to.found.get('CSS')?.get('shown.css'), 'the findings');
  const found = [...(to.found.get('CSS')?.get('shown.css') ?? [])].sort((a, b) => a.line - b.line);
  assert.deepEqual(
    found.map(one => [one.severity, one.line]),
    [
      ['warning', 2],
      ['error', 3],
    ],
  );
  assert.match(found[0]?.message ?? '', /^Unknown property: 'colr'/);
  assert.match(found[1]?.message ?? '', /^Property value expected/);
  await call('typed', { file: 'shown.css', text: GOOD, version: 2 }, host);
  await until(() => !to.found.get('CSS')?.get('shown.css'), 'the findings to go');
  await call('closed', { file: 'shown.css' }, host);
});

test('the agent is answered what is wrong in a file nobody has open', async () => {
  const host = hostWith(heard());
  const found = await call<Found>('findings', { path: 'wrong.css' }, host);
  assert.deepEqual(found.marks.map(one => one.line).sort(), [2, 3]);
  assert.match(foundSaid(found), /wrong\.css:3:\d+: error: Property value expected/);
  assert.deepEqual((await call<Found>('findings', { path: 'good.css' }, host)).marks, []);
});

test('the agent is answered what a property is for and what a place may hold', async () => {
  const host = hostWith(heard());
  const described = await call<LanguageDescribed | null>('describe', { file: 'good.css', line: 2, column: 4 }, host);
  assert.match(described?.text ?? '', /color of an element's text/);
  /* the pictures the service draws in what it says are left out */
  assert.doesNotMatch(described?.text ?? '', /data:image/);
  const completed = await call<LanguageCompleted>('complete', { file: 'typing.css', line: 2, column: 14 }, host);
  const labels = completed.items.map(one => one.label);
  assert.ok(labels.includes('flex') && labels.includes('block'), labels.slice(0, 8).join(' '));
});

test('the worker answers plain data, and refuses what it does not know', async () => {
  const found = await work.run({ do: 'check', text: WRONG });
  assert.deepEqual(JSON.parse(JSON.stringify(found)), found);
  assert.throws(() => work.run({ do: 'run', text: '' }), /does not answer/);
  assert.throws(() => work.run(null), /does not answer/);
});

test('nothing the worker is made of makes code of a text, which the page policy of the online version forbids', async () => {
  const { readdir, readFile } = await import('node:fs/promises');
  /* the modules the bundle of the worker takes of each package, as the packages say them for a browser */
  const folders = [
    'node_modules/vscode-css-languageservice/lib/esm',
    'node_modules/vscode-uri/lib/esm',
    'node_modules/vscode-languageserver-types/lib/esm',
    'node_modules/vscode-languageserver-textdocument/lib/esm',
    'node_modules/@vscode/l10n/dist',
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
