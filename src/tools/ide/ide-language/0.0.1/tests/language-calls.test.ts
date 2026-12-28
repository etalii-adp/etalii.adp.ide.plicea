/* The calls of every language tool (calls.ts, etalii.adp spec 126 contracts/language-calls.md), with the language
   server of the tests: each takes and answers what its row says, an answer about another text than the session knows
   is nothing, `offers` holds only what the language service said it can, places outside the project are left out, and
   an ask that is not answered in time is nothing without ending the session. */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, afterEach, before, test } from 'node:test';
import type { ToolCall } from '../../../../../core/platform/service/tool-call';
import type { ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import { wrongArgs } from '../../../../../core/service/workspace/agent/tools';
import {
  languageCalls,
  languageDisposed,
  type LanguageCompleted,
  type LanguageDescribed,
  type LanguagePlace,
  type LanguageSaid,
  type LanguageStateOf,
} from '../public';
import { heard, hostOf, saidOf, until } from './support';
import { present } from '../../../../../core/platform/present';

let root = '';
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'plicea-language-calls-'));
  await mkdir(join(root, 'lib'));
  await writeFile(join(root, 'lib', 'b.tl'), 'use alpha here\n');
});
after(async () => {
  /* on Windows a language service that is still ending holds its folder for a moment */
  await rm(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
});
const used: LanguageSaid[] = [];
afterEach(() => {
  for (const said of used.splice(0)) {
    languageDisposed(said);
  }
});
const language = (name: string, flags: readonly string[] = []): LanguageSaid => {
  const said = saidOf(name, flags);
  used.push(said);
  return said;
};
/* a call as the service makes it: its arguments are held first, as an agent function's are */
const call = <R>(
  said: LanguageSaid,
  name: string,
  args: Record<string, unknown>,
  host: ToolServiceHost,
): Promise<R> => {
  const one = languageCalls(said)[name] as ToolCall<Record<string, unknown>, R>;
  const wrong = wrongArgs(one.arguments, args);
  if (wrong) {
    return Promise.reject(new Error(wrong));
  }
  return Promise.resolve(one.run(args, host));
};
const TEXT = 'def alpha\nuse alpha and alphabet\nalp\n';

test('describe, complete, definition and uses answer what their rows say', async () => {
  const said = language('Rows');
  const host = hostOf(root, heard());
  await call(said, 'opened', { file: 'a.tl', text: TEXT, version: 1 }, host);
  await call(said, 'opened', { file: 'lib/b.tl', text: 'use alpha here\n', version: 1 }, host);

  const described = await call<LanguageDescribed | null>(
    said,
    'describe',
    { file: 'a.tl', line: 2, column: 6, version: 1 },
    host,
  );
  assert.deepEqual(described, {
    text: '**alpha** has 5 letters',
    from: { line: 2, column: 5 },
    to: { line: 2, column: 10 },
  });

  const completed = await call<LanguageCompleted>(
    said,
    'complete',
    { file: 'a.tl', line: 3, column: 4, version: 1 },
    host,
  );
  assert.deepEqual(completed, {
    items: [
      { label: 'alpha', detail: 'word', insert: 'alpha', from: { line: 3, column: 1 }, to: { line: 3, column: 4 } },
      {
        label: 'alphabet',
        detail: 'word',
        insert: 'alphabet',
        from: { line: 3, column: 1 },
        to: { line: 3, column: 4 },
      },
    ],
    more: false,
  });

  const defined = await call<LanguagePlace[]>(said, 'definition', { file: 'a.tl', line: 2, column: 6 }, host);
  assert.deepEqual(defined, [{ file: 'a.tl', line: 1, column: 5 }]);

  const uses = await call<Array<LanguagePlace & { text: string }>>(
    said,
    'uses',
    { file: 'a.tl', line: 1, column: 6 },
    host,
  );
  assert.deepEqual(uses, [
    { file: 'a.tl', line: 1, column: 5, text: 'def alpha' },
    { file: 'a.tl', line: 2, column: 5, text: 'use alpha and alphabet' },
    { file: 'lib/b.tl', line: 1, column: 5, text: 'use alpha here' },
  ]);
});

test('an answer about another text than the session knows is nothing', async () => {
  const said = language('Versions');
  const host = hostOf(root, heard());
  await call(said, 'opened', { file: 'a.tl', text: TEXT, version: 5 }, host);
  assert.equal(await call(said, 'describe', { file: 'a.tl', line: 2, column: 6, version: 4 }, host), null);
  assert.deepEqual(await call(said, 'complete', { file: 'a.tl', line: 3, column: 4, version: 6 }, host), {
    items: [],
    more: false,
  });
  assert.notEqual(await call(said, 'describe', { file: 'a.tl', line: 2, column: 6, version: 5 }, host), null);
});

test('rename lists the files it changes, hands their whole new texts over as one, and is refused where it cannot', async () => {
  const said = language('Renames');
  const written: Array<{ label: string; texts: Readonly<Record<string, string>> }> = [];
  const host: ToolServiceHost = {
    ...hostOf(root, heard()),
    rewrite: (label, texts) => {
      written.push({ label, texts });
      return Promise.resolve();
    },
  };
  await call(said, 'opened', { file: 'a.tl', text: TEXT, version: 1 }, host);
  await call(said, 'opened', { file: 'lib/b.tl', text: 'use alpha here\n', version: 1 }, host);
  const place = { file: 'a.tl', line: 1, column: 6, to: 'beta' };
  const files = [
    { file: 'a.tl', changes: 2 },
    { file: 'lib/b.tl', changes: 1 },
  ];
  assert.deepEqual(await call(said, 'rename', { ...place, apply: false }, host), { files, applied: false });
  assert.deepEqual(written, []);
  assert.deepEqual(await call(said, 'rename', { ...place, apply: true }, host), { files, applied: true });
  assert.deepEqual(written, [
    {
      label: 'Rename to beta',
      texts: { 'a.tl': 'def beta\nuse beta and alphabet\nalp\n', 'lib/b.tl': 'use beta here\n' },
    },
  ]);
  /* a place with no name, and a host that changes no files */
  await assert.rejects(call(said, 'rename', { ...place, line: 4, column: 1, apply: true }, host), /nothing to rename/);
  await assert.rejects(
    call(said, 'rename', { ...place, apply: true }, { ...host, rewrite: undefined }),
    /cannot be changed from here/,
  );
  /* held before it runs: a rename says whether it applies */
  await assert.rejects(call(said, 'rename', place, host), /apply/);
});

test('offers holds only what the language service said it can', async () => {
  const said = language('Offers', ['--no-rename']);
  const host = hostOf(root, heard());
  await call(said, 'opened', { file: 'a.tl', text: TEXT, version: 1 }, host);
  const state = await call<LanguageStateOf>(said, 'state', {}, host);
  assert.deepEqual(state.offers, ['describe', 'complete', 'definition', 'uses']);
});

test('an ask that is not answered in time is nothing, and the session runs on', async () => {
  const said = language('Slow', ['--slow']);
  const host = hostOf(root, heard());
  await call(said, 'opened', { file: 'a.tl', text: TEXT, version: 1 }, host);
  const before = Date.now();
  assert.equal(await call(said, 'describe', { file: 'a.tl', line: 2, column: 6, version: 1 }, host), null);
  assert.ok(Date.now() - before >= 4900, 'it waited its five seconds');
  assert.equal((await call<LanguageStateOf>(said, 'state', {}, host)).state, 'running');
  assert.equal((await call<LanguagePlace[]>(said, 'definition', { file: 'a.tl', line: 2, column: 6 }, host)).length, 1);
});

test('a file outside the project is refused, and a place outside it is left out of an answer', async () => {
  const said = language('Outside', ['--outside']);
  const host = hostOf(root, heard());
  await call(said, 'opened', { file: 'a.tl', text: TEXT, version: 1 }, host);
  await assert.rejects(
    call(said, 'describe', { file: '../elsewhere/a.tl', line: 1, column: 1 }, host),
    /no address of a file/,
  );
  await assert.rejects(
    call(said, 'opened', { file: '/etc/passwd', text: 'x', version: 1 }, host),
    /no address of a file/,
  );
  assert.deepEqual(await call(said, 'definition', { file: 'a.tl', line: 2, column: 6 }, host), [
    { file: 'a.tl', line: 1, column: 1 },
  ]);
});

test('the arguments of a call are held before it runs', async () => {
  const said = language('Held');
  const host = hostOf(root, heard());
  await assert.rejects(call(said, 'opened', { file: 'a.tl', text: 'x' }, host), /version/);
  await assert.rejects(call(said, 'describe', { file: 'a.tl', line: 0, column: 1 }, host), /line/);
  await assert.rejects(call(said, 'describe', { file: 'a.tl', line: '1', column: 1 }, host), /line/);
  await assert.rejects(call(said, 'closed', {}, host), /file/);
});

test('the agent is answered what was found and how the service is, in words', async () => {
  const said = language('Words');
  const to = heard();
  const host = hostOf(root, to);
  const calls = languageCalls(said);
  await call(said, 'opened', { file: 'a.tl', text: 'wrong\n', version: 1 }, host);
  await call(said, 'opened', { file: 'lib/b.tl', text: 'odd\n', version: 1 }, host);
  await until(() => to.found.get('Words')?.size === 2, 'the findings');
  const findings = present(calls.findings, 'calls.findings');
  const all = findings.agent?.said(await findings.run({ path: '' }, host), { path: '' });
  assert.equal(all, 'a.tl:1:1: error: This is wrong. [T001]\nlib/b.tl:1:1: warning: This is odd. [T002]');
  const under = findings.agent?.said(await findings.run({ path: 'lib' }, host), { path: 'lib' });
  assert.equal(under, 'lib/b.tl:1:1: warning: This is odd. [T002]');
  const state = present(calls.state, 'calls.state');
  assert.equal(
    state.agent?.said(await state.run({}, host), {}),
    'The Words language service runs (version 1.0.0). It answers: describe, complete, definition, uses, rename.',
  );
  /* every call the agent may make says what it does, and rename and fix alone change anything */
  for (const [name, one] of Object.entries(calls)) {
    if (one.agent) {
      assert.ok(one.agent.meta.title, name);
      assert.equal(one.agent.meta.effect.does, name === 'rename' || name === 'fix' ? 'changes' : 'reads', name);
    }
  }
  assert.deepEqual(
    Object.entries(calls).flatMap(([name, one]) => (one.agent ? [name] : [])),
    ['state', 'describe', 'definition', 'uses', 'rename', 'fixes', 'fix', 'findings'],
  );
  assert.equal(
    present(calls.rename, 'calls.rename').agent?.said({ files: [{ file: 'a.tl', changes: 2 }], applied: true }, {}),
    'Changed 1 file:\na.tl: 2 places',
  );
});
