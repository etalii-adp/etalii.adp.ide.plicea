/* A language service that is part of Plicea (builtin.ts, etalii.adp spec 126 research R4): a session with one behaves
   as one with a program does. It starts when a file is first shown, tells what the worker finds in the text as it is
   now, answers what the language offers at a place, starts no program, rests when nobody asks, and a file its tool
   has no help for gets none. The worker of the test answers in the test itself. */
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, afterEach, before, test } from 'node:test';
import type { ToolCall } from '../../../../../core/platform/service/tool-call';
import type { ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import {
  clock,
  languageCalls,
  languageDisposed,
  languageSessions,
  type LanguageSaid,
  type LanguageStateOf,
} from '../public';
import { heard, hostOf, until, type Heard } from './support';
import { standIn } from '../../../../../../test/support/stand-in';

let root = '';
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'plicea-builtin-'));
});
after(async () => {
  await rm(root, { recursive: true, force: true });
});

const real = { ...clock };
let idle: Array<() => void> = [];
before(() => {
  clock.later = (run, ms) => {
    if (ms >= 60_000) {
      idle.push(run);
      return () => {
        idle = idle.filter(one => one !== run);
      };
    }
    return real.later(run, ms);
  };
});
after(() => {
  clock.later = real.later;
});

/* what the worker of the test was asked, and how long it takes to answer */
interface Asked {
  readonly what: string;
  readonly address: string;
  readonly text: string;
  readonly line?: number;
}
let asked: Asked[] = [];
let slow = 0;
const used: LanguageSaid[] = [];
afterEach(() => {
  for (const said of used.splice(0)) {
    languageDisposed(said);
  }
  asked = [];
  slow = 0;
  idle = [];
});

/* a language of the test: every line that reads "wrong" is one, a place is described by its line, and a file whose
   name begins with "none" gets no help */
const language = (name: string): LanguageSaid => {
  const said: LanguageSaid = {
    name,
    endings: ['.bl'],
    id: () => 'builtlanguage',
    builtIn: {
      tool: 'test-worker',
      offers: ['describe', 'complete'],
      asked: (what, file, position) =>
        file.address.startsWith('none')
          ? undefined
          : { what, address: file.address, text: file.text, ...(position ? { line: position.line } : {}) },
    },
  };
  used.push(said);
  return said;
};
const hostWith = (to: Heard): ToolServiceHost => ({
  ...hostOf(root, to),
  io: () => {
    throw new Error('A built-in language service starts no program and reads no file itself.');
  },
  worker: {
    ask: async <R>(tool: string, request: unknown): Promise<R> => {
      assert.equal(tool, 'test-worker');
      const one = request as Asked;
      asked.push(one);
      if (slow) {
        await new Promise(done => setTimeout(done, slow));
      }
      if (one.what === 'check') {
        return one.text.split('\n').flatMap((line, at) =>
          line === 'wrong'
            ? [
                {
                  range: { start: { line: at, character: 0 }, end: { line: at, character: 5 } },
                  severity: 1,
                  message: 'This is wrong.',
                },
              ]
            : [],
        ) as R;
      }
      if (one.what === 'describe') {
        return standIn<R>({ contents: { kind: 'plaintext', value: `line ${one.line} of ${one.address}` } });
      }
      return standIn<R>({ isIncomplete: false, items: [{ label: 'alpha' }, { label: 'beta' }] });
    },
  },
});
const call = <R>(said: LanguageSaid, name: string, args: Record<string, unknown>, host: ToolServiceHost): Promise<R> =>
  Promise.resolve((languageCalls(said)[name] as ToolCall<Record<string, unknown>, R>).run(args, host));
const stateOf = (said: LanguageSaid, host: ToolServiceHost): Promise<LanguageStateOf> => call(said, 'state', {}, host);

test('a built-in language service starts when a file is shown, and tells what its worker finds', async () => {
  const said = language('Built');
  const to = heard();
  const host = hostWith(to);
  assert.equal((await stateOf(said, host)).state, 'resting');
  await call(said, 'opened', { file: 'a.bl', text: 'fine\nwrong\n', version: 1 }, host);
  const state = await stateOf(said, host);
  assert.equal(state.state, 'running');
  assert.deepEqual(state.offers, ['describe', 'complete']);
  /* it is no program */
  assert.deepEqual(
    languageSessions().filter(one => one.key.includes('\nBuilt\n')),
    [{ key: 'project\nBuilt\n', state: 'running' }],
  );
  await until(() => !!to.found.get('Built')?.get('a.bl'), 'the findings');
  assert.deepEqual(to.found.get('Built')?.get('a.bl'), [
    { severity: 'error', message: 'This is wrong.', line: 2, column: 1, endLine: 2, endColumn: 6 },
  ]);
  assert.deepEqual(asked[0], { what: 'check', address: 'a.bl', text: 'fine\nwrong\n' });
  await call(said, 'typed', { file: 'a.bl', text: 'fine\n', version: 2 }, host);
  await until(() => !to.found.get('Built')?.get('a.bl'), 'the findings to go');
});

test('it answers what the language offers at a place, of the text as it is shown', async () => {
  const said = language('Places');
  const host = hostWith(heard());
  await call(said, 'opened', { file: 'folder/b.bl', text: 'one\ntwo\n', version: 1 }, host);
  const described = await call<{ text: string } | null>(
    said,
    'describe',
    { file: 'folder/b.bl', line: 2, column: 1 },
    host,
  );
  assert.equal(described?.text, 'line 1 of folder/b.bl');
  assert.equal(asked.filter(one => one.what === 'describe').at(-1)?.text, 'one\ntwo\n');
  const completed = await call<{ items: ReadonlyArray<{ label: string }> }>(
    said,
    'complete',
    { file: 'folder/b.bl', line: 1, column: 1 },
    host,
  );
  assert.deepEqual(
    completed.items.map(one => one.label),
    ['alpha', 'beta'],
  );
});

test('what is told of a file is of its text as it is now, however long a check takes', async () => {
  const said = language('Typing');
  const to = heard();
  const host = hostWith(to);
  slow = 60;
  await call(said, 'opened', { file: 'c.bl', text: 'wrong\n', version: 1 }, host);
  await call(said, 'typed', { file: 'c.bl', text: 'wrong\nwrong\n', version: 2 }, host);
  await call(said, 'typed', { file: 'c.bl', text: 'fine\nfine\nwrong\n', version: 3 }, host);
  await until(() => to.found.get('Typing')?.get('c.bl')?.[0]?.line === 3, 'the findings of the last text');
  assert.equal(to.found.get('Typing')?.get('c.bl')?.length, 1);
  /* one check at a time: the text in between was never checked */
  const checks = asked.filter(one => one.what === 'check').map(one => one.text);
  assert.deepEqual(checks, ['wrong\n', 'fine\nfine\nwrong\n']);
});

test('a file its tool has no help for gets none, and the worker is not asked', async () => {
  const said = language('Nothing');
  const to = heard();
  const host = hostWith(to);
  await call(said, 'opened', { file: 'none.bl', text: 'wrong\n', version: 1 }, host);
  assert.equal((await stateOf(said, host)).state, 'running');
  assert.equal(await call(said, 'describe', { file: 'none.bl', line: 1, column: 1 }, host), null);
  await new Promise(done => setTimeout(done, 50));
  assert.equal(to.found.get('Nothing')?.get('none.bl'), undefined);
  assert.deepEqual(asked, []);
});

test('it rests when nobody asked it anything, and answers again when asked', async () => {
  const said = language('Rests');
  const to = heard();
  const host = hostWith(to);
  await call(said, 'opened', { file: 'd.bl', text: 'wrong\n', version: 1 }, host);
  await until(() => !!to.found.get('Rests')?.get('d.bl'), 'the findings');
  for (const run of idle.splice(0)) {
    run();
  }
  assert.equal((await stateOf(said, host)).state, 'resting');
  /* what it found stays while it rests */
  assert.equal(to.found.get('Rests')?.get('d.bl')?.length, 1);
  const described = await call<{ text: string } | null>(said, 'describe', { file: 'd.bl', line: 1, column: 1 }, host);
  assert.equal(described?.text, 'line 0 of d.bl');
  assert.equal((await stateOf(said, host)).state, 'running');
});

test('switched off in its settings it does nothing', async () => {
  const said = language('Off');
  const to = heard();
  const host = hostWith(to);
  to.settings.on = false;
  await call(said, 'opened', { file: 'e.bl', text: 'wrong\n', version: 1 }, host);
  assert.equal((await stateOf(said, host)).state, 'off');
  assert.deepEqual(asked, []);
});

/* a language of the test whose files name on their first line another one they are checked with: what is wrong in that
   one is wrong in them, as in a file that names its schema */
const naming = (name: string): LanguageSaid => {
  const said = language(name);
  const made: LanguageSaid = {
    ...said,
    builtIn: {
      tool: 'test-worker',
      offers: [],
      asked: async (what, file, _position, host) => ({
        what,
        address: file.address,
        text: `${file.text}\n${(await host.text?.(file.text.split('\n')[0] ?? '')) ?? ''}`,
      }),
    },
  };
  used.push(made);
  return made;
};
/* a host on files of the test, by their address, and what is found in one of them now */
const onFiles = (to: Heard, files: Map<string, string>): ToolServiceHost => ({
  ...hostWith(to),
  text: address => Promise.resolve(files.get(address)),
});

test('what was found in a file follows the file on disk once no page shows it', async () => {
  const said = language('Left');
  const to = heard();
  const files = new Map([['a.bl', 'wrong\n']]);
  const host = onFiles(to, files);
  const found = (): boolean => !!to.found.get('Left')?.get('a.bl');
  await call(said, 'opened', { file: 'a.bl', text: 'wrong\n', version: 1 }, host);
  await until(found, 'the finding');
  await call(said, 'closed', { file: 'a.bl' }, host);
  files.set('a.bl', 'fine\n');
  to.changed?.(['a.bl']);
  await until(() => !found(), 'the finding to go');
  files.set('a.bl', 'wrong\n');
  to.changed?.(['.']);
  await until(found, 'the finding again, where nothing says which file changed');
  files.delete('a.bl');
  to.changed?.(['a.bl']);
  await until(() => !found(), 'the finding of a file that is gone to go');
});

test('a file that is still open and that no page tells of is looked at as it is on disk', async () => {
  const said = language('Behind');
  const to = heard();
  const files = new Map([['a.bl', 'wrong\n']]);
  const host = onFiles(to, files);
  const found = (): boolean => !!to.found.get('Behind')?.get('a.bl');
  await call(said, 'opened', { file: 'a.bl', text: 'wrong\n', version: 1 }, host);
  await until(found, 'the finding');
  /* what a page saved is what it told: it is not looked at twice */
  const before = asked.length;
  to.changed?.(['a.bl']);
  await new Promise(done => setTimeout(done, 700));
  assert.equal(asked.length, before);
  files.set('a.bl', 'fine\n');
  to.changed?.(['a.bl']);
  await until(() => !found(), 'the finding to go');
});

test('a file is looked at again when one it was checked with changed, open or not, also after a rest', async () => {
  const said = naming('Naming');
  const to = heard();
  const files = new Map([
    ['a.bl', 'sub/schema\n'],
    ['sub/schema', 'fine\n'],
  ]);
  const host = onFiles(to, files);
  const found = (): boolean => !!to.found.get('Naming')?.get('a.bl');
  await call(said, 'opened', { file: 'a.bl', text: 'sub/schema\n', version: 1 }, host);
  await until(() => asked.length > 0, 'the check');
  files.set('sub/schema', 'wrong\n');
  to.changed?.(['sub/schema']);
  await until(found, 'the finding of the open file');
  await call(said, 'closed', { file: 'a.bl' }, host);
  files.delete('sub/schema');
  to.changed?.(['sub', 'moved']);
  await until(() => !found(), 'the finding to go with the folder');
  for (const rest of idle.splice(0)) {
    rest();
  }
  assert.equal((await stateOf(said, host)).state, 'resting');
  files.set('sub/schema', 'wrong\n');
  to.changed?.(['sub/schema']);
  await until(found, 'the finding of a file no page shows, after a rest');
});
