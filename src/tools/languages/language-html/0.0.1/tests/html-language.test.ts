/* The HTML language as its calls answer (etalii.adp spec 126, story 5): a file that is shown as text is told to
   Problems as it is typed, for the tags that do not match; the agent is answered what is wrong in a file nobody has
   open, what an element or an attribute is for and what a place may hold. The work of its worker is done in the thread
   of the test. */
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
import { unmatched, type TagRead } from '../tags';

const GOOD = '<!doctype html>\n<main>\n  <p>One\n  <img src="a.png" alt="A">\n  <br />\n</main>\n';
const WRONG = '<main>\n  <div><span>two</div>\n  </b>\n<section>\n';

let root = '';
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'plicea-html-language-'));
  await writeFile(join(root, 'good.html'), GOOD);
  await writeFile(join(root, 'wrong.html'), WRONG);
  await writeFile(join(root, 'typing.html'), '<main>\n  <im\n</main>\n');
});
after(async () => {
  languageDisposed(said);
  await rm(root, { recursive: true, force: true });
});

const hostWith = (to: Heard): ToolServiceHost => ({
  ...hostOf(root, to),
  worker: {
    ask: async <R>(tool: string, request: unknown): Promise<R> => {
      assert.equal(tool, 'language-html');
      return (await work.run(request)) as R;
    },
  },
});
const call = <R>(name: string, args: Record<string, unknown>, host: ToolServiceHost): Promise<R> =>
  Promise.resolve((service.calls[name] as ToolCall<Record<string, unknown>, R>).run(args, host));
type Found = Parameters<typeof foundSaid>[0];

test('it serves HTML files everywhere, with a language service that is part of Plicea and its own', async () => {
  assert.deepEqual([...named.serves], ['.html', '.htm']);
  assert.deepEqual([...runsOn], ['web', 'local']);
  assert.deepEqual(
    needs.map(need => need.tool),
    ['ide-language', 'library-color-schemes'],
  );
  assert.equal(said.program, undefined);
  assert.equal(said.builtIn?.tool, 'language-html');
  const state = await call<LanguageStateOf>('state', {}, hostWith(heard()));
  assert.equal(state.name, 'HTML');
  assert.equal(state.state, 'resting');
});

test('the tags that do not match are found, and those HTML lets a writer leave open are not', () => {
  const tag = (name: string, is: TagRead['is'], from: number): TagRead => ({ name, is, from, to: from + name.length });
  assert.deepEqual(unmatched([tag('p', 'opens', 1), tag('li', 'opens', 5), tag('br', 'opens', 9)]), []);
  assert.deepEqual(
    unmatched([tag('div', 'opens', 1), tag('span', 'opens', 6), tag('div', 'closes', 20), tag('b', 'closes', 30)]).map(
      one => [one.from, one.severity, one.message],
    ),
    [
      [6, 2, '<span> is not closed before </div>.'],
      [30, 1, '</b> closes no element that is open.'],
    ],
  );
  assert.deepEqual(
    unmatched([tag('section', 'opens', 1), tag('br', 'closes', 12)]).map(one => one.message),
    ['<section> is opened here and never closed.', '<br> has no closing tag.'],
  );
});

test('an HTML file that is shown is told to Problems as it is typed', async () => {
  const to = heard();
  const host = hostWith(to);
  await call('opened', { file: 'shown.html', text: WRONG, version: 1 }, host);
  await until(() => !!to.found.get('HTML')?.get('shown.html'), 'the findings');
  const found = [...(to.found.get('HTML')?.get('shown.html') ?? [])].sort((a, b) => a.line - b.line);
  assert.deepEqual(
    found.map(one => [one.severity, one.line, one.message]),
    [
      ['warning', 1, '<main> is opened here and never closed.'],
      ['warning', 2, '<span> is not closed before </div>.'],
      ['error', 3, '</b> closes no element that is open.'],
      ['warning', 4, '<section> is opened here and never closed.'],
    ],
  );
  await call('typed', { file: 'shown.html', text: GOOD, version: 2 }, host);
  await until(() => !to.found.get('HTML')?.get('shown.html'), 'the findings to go');
  await call('closed', { file: 'shown.html' }, host);
});

test('the agent is answered what is wrong in a file nobody has open', async () => {
  const host = hostWith(heard());
  const found = await call<Found>('findings', { path: 'wrong.html' }, host);
  assert.equal(found.marks.length, 4);
  assert.match(foundSaid(found), /wrong\.html:3:\d+: error: <\/b> closes no element that is open\./);
  assert.deepEqual((await call<Found>('findings', { path: 'good.html' }, host)).marks, []);
});

test('the agent is answered what an element and an attribute are for, and what a place may hold', async () => {
  const host = hostWith(heard());
  const element = await call<LanguageDescribed | null>('describe', { file: 'good.html', line: 4, column: 5 }, host);
  assert.match(element?.text ?? '', /img element represents an image/);
  assert.doesNotMatch(element?.text ?? '', /data:image/);
  const attribute = await call<LanguageDescribed | null>('describe', { file: 'good.html', line: 4, column: 9 }, host);
  assert.match(attribute?.text ?? '', /image URL/);
  const completed = await call<LanguageCompleted>('complete', { file: 'typing.html', line: 2, column: 6 }, host);
  const labels = completed.items.map(one => one.label);
  assert.ok(labels.includes('img') && labels.includes('main'), labels.slice(0, 8).join(' '));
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
    'node_modules/vscode-html-languageservice/lib/esm',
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
