/* The sessions with a language service (sessions.ts, etalii.adp spec 126 FR-005 to FR-009), with the language server
   of the tests as its program and a clock of the test: a session starts when a file is first shown and not before,
   each project has a program of its own, it ends when nobody asked it anything for the idle time and starts again when
   asked, a program that ends by itself is started again a few times and then left stopped with a finding that says
   why, and switching it off or taking its tool away ends it and takes away what it found. */
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, afterEach, before, test } from 'node:test';
import type { ToolCall } from '../../../../../core/platform/service/tool-call';
import type { ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import {
  clock,
  IDLE_MS,
  languageCalls,
  languageDisposed,
  languageSessions,
  MOST_RESTARTS,
  type LanguageSaid,
  type LanguageStateOf,
} from '../public';
import { heard, hostOf, saidOf, until } from './support';

let root = '';
let other = '';
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'plicea-language-'));
  other = await mkdtemp(join(tmpdir(), 'plicea-language-'));
  await writeFile(join(root, 'a.tl'), 'def alpha\n');
});
after(async () => {
  await rm(root, { recursive: true, force: true });
  await rm(other, { recursive: true, force: true });
});

/* the clock of the test: what waits for the idle time is kept and run when the test says, the rest waits as it is */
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
  clock.now = real.now;
});

const used: LanguageSaid[] = [];
afterEach(() => {
  for (const said of used.splice(0)) {
    languageDisposed(said);
  }
  idle = [];
  clock.now = real.now;
});
const language = (name: string, flags: readonly string[] = [], more = {}): LanguageSaid => {
  const said = saidOf(name, flags, more);
  used.push(said);
  return said;
};
const call = <R>(said: LanguageSaid, name: string, args: Record<string, unknown>, host: ToolServiceHost): Promise<R> =>
  Promise.resolve((languageCalls(said)[name] as ToolCall<Record<string, unknown>, R>).run(args, host));
const stateOf = (said: LanguageSaid, host: ToolServiceHost): Promise<LanguageStateOf> => call(said, 'state', {}, host);
const pids = (name: string): number[] =>
  languageSessions()
    .filter(one => one.key.includes(`\n${name}\n`))
    .flatMap(one => (one.pid === undefined ? [] : [one.pid]));
const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

test('a session starts when a file is first shown, not before, and tells what it finds', async () => {
  const said = language('First');
  const to = heard();
  const host = hostOf(root, to);
  assert.equal((await stateOf(said, host)).state, 'resting');
  assert.deepEqual(pids('First'), []);
  await call(said, 'opened', { file: 'a.tl', text: 'def alpha\nwrong alpha\nodd\nnote\n', version: 1 }, host);
  const state = await stateOf(said, host);
  assert.equal(state.state, 'running');
  assert.equal(state.version, '1.0.0');
  assert.deepEqual(state.offers, ['describe', 'complete', 'definition', 'uses', 'rename']);
  await until(() => !!to.found.get('First')?.get('a.tl'), 'the findings');
  assert.deepEqual(to.found.get('First')?.get('a.tl'), [
    { severity: 'error', message: 'This is wrong.', line: 2, column: 1, endLine: 2, endColumn: 6, code: 'T001' },
    { severity: 'warning', message: 'This is odd.', line: 3, column: 1, endLine: 3, endColumn: 4, code: 'T002' },
    { severity: 'remark', message: 'This is noted.', line: 4, column: 1, endLine: 4, endColumn: 5, code: 'T003' },
  ]);
  /* the pages were told the state, and the marks of the file */
  assert.ok(to.pushed.some(one => one.state === 'starting'));
  assert.equal(to.pushed.filter(one => one.file === 'a.tl').at(-1)?.marks?.length, 3);
  /* typing takes a finding away, and showing the same text again tells nothing twice */
  await call(said, 'typed', { file: 'a.tl', text: 'def alpha\n', version: 2 }, host);
  await until(() => !to.found.get('First')?.get('a.tl'), 'the findings to go');
});

test('one that asks to be asked, by more than one name, is asked for each, and again when it says that changed', async () => {
  let open: (() => void) | undefined;
  let listed: readonly string[] = [];
  const said = saidOf('Named', ['--named'], {
    ready: async ({ tell, list, uri }) => {
      listed = (await list('')).map(one => one.name);
      assert.match(uri('a.tl'), /^file:\/\/.*\/a\.tl$/);
      open = () => {
        tell('test/open', {});
      };
    },
  });
  used.push(said);
  const to = heard();
  const host = hostOf(root, to);
  await call(said, 'opened', { file: 'a.tl', text: 'def alpha\nwrong alpha\nodd\n', version: 1 }, host);
  /* what it finds by one name is told, while the other has nothing yet */
  await until(() => !!to.found.get('Named')?.get('a.tl'), 'the findings of the rest');
  assert.deepEqual(
    to.found
      .get('Named')
      ?.get('a.tl')
      ?.map(one => one.code),
    ['T002'],
  );
  assert.deepEqual(listed, ['a.tl'], 'it was handed what the folder holds');
  /* it says that what it finds changed: both are asked again, and told as one */
  open?.();
  await until(() => to.found.get('Named')?.get('a.tl')?.length === 2, 'the findings of both');
  assert.deepEqual(
    to.found
      .get('Named')
      ?.get('a.tl')
      ?.map(one => one.code)
      .sort(),
    ['T001', 'T002'],
  );
  /* typing asks again, for the text as it is now */
  await call(said, 'typed', { file: 'a.tl', text: 'def alpha\nwrong alpha\n', version: 2 }, host);
  await until(() => to.found.get('Named')?.get('a.tl')?.length === 1, 'the finding that went');
  assert.equal(to.found.get('Named')?.get('a.tl')?.[0]?.code, 'T001');
});

test('two projects have a program each', async () => {
  const said = language('Second');
  const one = hostOf(root, heard(), 'project-one');
  const two = hostOf(other, heard(), 'project-two');
  await call(said, 'opened', { file: 'a.tl', text: 'fine\n', version: 1 }, one);
  await call(said, 'opened', { file: 'a.tl', text: 'fine\n', version: 1 }, two);
  const both = pids('Second');
  assert.equal(new Set(both).size, 2);
  assert.ok(both.every(alive));
});

test('a session ends when nobody asked it anything for the idle time, keeps what it found, and starts again when asked', async () => {
  const said = language('Third');
  const to = heard();
  const host = hostOf(root, to);
  await call(said, 'opened', { file: 'a.tl', text: 'wrong\n', version: 1 }, host);
  await until(() => !!to.found.get('Third')?.get('a.tl'), 'the findings');
  const [pid] = pids('Third');
  assert.ok(pid !== undefined && alive(pid));
  assert.equal(idle.length, 1);
  idle[0]?.();
  assert.equal((await stateOf(said, host)).state, 'resting');
  await until(() => !alive(pid), 'the program to end');
  assert.equal(to.found.get('Third')?.get('a.tl')?.length, 1, 'what it found stays while it rests');
  /* asked again, it starts again and knows the files that are shown */
  const described = await call<{ text: string } | null>(
    said,
    'describe',
    { file: 'a.tl', line: 1, column: 2, version: 1 },
    host,
  );
  assert.equal(described?.text, '**wrong** has 5 letters');
  const [again] = pids('Third');
  assert.ok(again !== undefined && again !== pid);
});

test('the idle time is the setting of the tool, in minutes, and ten minutes where it says nothing', async () => {
  const said = language('Idle');
  const to = heard();
  const waited: number[] = [];
  const kept = clock.later;
  clock.later = (run, ms) => {
    waited.push(ms);
    return kept(run, ms);
  };
  try {
    await call(said, 'opened', { file: 'a.tl', text: 'fine\n', version: 1 }, hostOf(root, to));
    assert.ok(waited.includes(IDLE_MS));
    to.settings.idle = '3';
    await call(said, 'typed', { file: 'a.tl', text: 'fine too\n', version: 2 }, hostOf(root, to));
    assert.ok(waited.includes(3 * 60_000));
  } finally {
    clock.later = kept;
  }
});

test('a program that ends by itself is started again a few times, then left stopped with a finding that says why', async () => {
  const said = language('Fourth', ['--crash']);
  const to = heard();
  const host = hostOf(root, to);
  await call(said, 'opened', { file: 'a.tl', text: 'wrong\n', version: 1 }, host);
  const seen = new Set<number>(pids('Fourth'));
  for (let round = 0; round <= MOST_RESTARTS; round++) {
    /* the text that ends it is told again each time it comes up, as the text of a shown file is */
    await call(said, 'typed', { file: 'a.tl', text: `crash ${round}\n`, version: 2 + round }, host);
    await until(
      () =>
        languageSessions().some(
          one =>
            one.key.includes('\nFourth\n') &&
            (one.state === 'stopped' || (one.pid !== undefined && !seen.has(one.pid))),
        ),
      `round ${round}`,
    );
    for (const pid of pids('Fourth')) {
      seen.add(pid);
    }
    if (languageSessions().some(one => one.key.includes('\nFourth\n') && one.state === 'stopped')) {
      break;
    }
    await until(
      () => languageSessions().some(one => one.key.includes('\nFourth\n') && one.state !== 'starting'),
      'it to come up',
    );
  }
  const state = await stateOf(said, host);
  assert.equal(state.state, 'stopped');
  assert.match(state.why ?? '', /ended by itself 4 times in a row \(exit code 3\)/);
  assert.equal(seen.size, 1 + MOST_RESTARTS, 'it was started once and again three times');
  assert.deepEqual([...(to.found.get('Fourth')?.keys() ?? [])], ['']);
  assert.match(to.found.get('Fourth')?.get('')?.[0]?.message ?? '', /ended by itself/);
  assert.equal(to.found.get('Fourth')?.get('')?.[0]?.severity, 'warning');
  /* a person starts it again */
  await call(said, 'restart', {}, host);
  assert.equal((await stateOf(said, host)).state, 'running');
  assert.equal(to.found.get('Fourth')?.get(''), undefined);
});

test('one that is switched off does not start, and says so', async () => {
  const said = language('Fifth');
  const to = heard();
  to.settings.on = false;
  const host = hostOf(root, to);
  await call(said, 'opened', { file: 'a.tl', text: 'wrong\n', version: 1 }, host);
  const state = await stateOf(said, host);
  assert.equal(state.state, 'off');
  assert.match(state.why ?? '', /switched off/);
  assert.deepEqual(pids('Fifth'), []);
  /* switched on, it starts with the next thing it is told */
  to.settings.on = true;
  await call(said, 'typed', { file: 'a.tl', text: 'wrong again\n', version: 2 }, host);
  assert.equal((await stateOf(said, host)).state, 'running');
});

test('one whose program is not on the computer is not installed, in the words of its tool', async () => {
  const said = language('Sixth', [], {
    find: () => {
      return Promise.reject(new Error('sixth-server was not found on this computer.'));
    },
  });
  const host = hostOf(root, heard());
  await call(said, 'opened', { file: 'a.tl', text: 'wrong\n', version: 1 }, host);
  const state = await stateOf(said, host);
  assert.equal(state.state, 'not-installed');
  assert.equal(state.why, 'sixth-server was not found on this computer.');
});

test('asked how it is after its settings changed, it follows them: installed it starts, switched off it ends', async () => {
  let there = false;
  const said = language('Settled', [], {
    find: () => {
      if (!there) {
        return Promise.reject(new Error('settled-server was not found on this computer.'));
      }
      return Promise.resolve({ command: process.execPath, path: [] });
    },
  });
  const to = heard();
  const host = hostOf(root, to);
  await call(said, 'opened', { file: 'a.tl', text: 'wrong\n', version: 1 }, host);
  assert.equal((await stateOf(said, host)).state, 'not-installed');
  /* its program was installed: the file that is open is checked without being typed in again */
  there = true;
  assert.equal((await stateOf(said, host)).state, 'running');
  await until(() => !!to.found.get('Settled')?.get('a.tl')?.length, 'what it finds in the open file');
  const [pid] = pids('Settled');
  assert.ok(pid);
  /* switched off: it is ended, what it found is taken away, and the pages are told */
  to.settings.on = false;
  const off = await stateOf(said, host);
  assert.equal(off.state, 'off');
  assert.match(off.why ?? '', /switched off/);
  assert.equal(to.found.get('Settled')?.get('a.tl'), undefined);
  assert.equal(to.pushed.at(-1)?.state, 'off');
  await until(() => !alive(pid), 'its program to end');
  /* and on again */
  to.settings.on = true;
  assert.equal((await stateOf(said, host)).state, 'running');
  /* its program is taken away: it is ended, and says what its tool says */
  const [second] = pids('Settled');
  there = false;
  const gone = await stateOf(said, host);
  assert.equal(gone.state, 'not-installed');
  assert.equal(gone.why, 'settled-server was not found on this computer.');
  await until(() => second !== undefined && !alive(second), 'its program to end');
});

test('one that can run code of the project waits until the project is trusted', async () => {
  const { trustBy } = await import('../public');
  const said = language('Seventh', [], { runsCode: true as const });
  const host = hostOf(root, heard());
  let trusted = false;
  trustBy(() => Promise.resolve(trusted));
  try {
    await call(said, 'opened', { file: 'a.tl', text: 'wrong\n', version: 1 }, host);
    assert.equal((await stateOf(said, host)).state, 'untrusted');
    assert.deepEqual(pids('Seventh'), []);
    trusted = true;
    await call(said, 'typed', { file: 'a.tl', text: 'wrong\n', version: 2 }, host);
    assert.equal((await stateOf(said, host)).state, 'running');
  } finally {
    trustBy(() => Promise.resolve(true));
  }
});

test('taking the tool away ends its programs and takes away what they found', async () => {
  const said = language('Eighth');
  const to = heard();
  await call(said, 'opened', { file: 'a.tl', text: 'wrong\n', version: 1 }, hostOf(root, to));
  await until(() => !!to.found.get('Eighth')?.get('a.tl'), 'the findings');
  const [pid] = pids('Eighth');
  languageDisposed(said);
  assert.equal(to.found.get('Eighth'), undefined);
  assert.deepEqual(
    languageSessions().filter(one => one.key.includes('\nEighth\n')),
    [],
  );
  await until(() => pid !== undefined && !alive(pid), 'the program to end');
  assert.equal(to.pushed.at(-1)?.state, 'off');
});

test('closing the project ends its program', async () => {
  const said = language('Ninth');
  const to = heard();
  await call(said, 'opened', { file: 'a.tl', text: 'fine\n', version: 1 }, hostOf(root, to));
  const [pid] = pids('Ninth');
  to.closed?.();
  assert.deepEqual(
    languageSessions().filter(one => one.key.includes('\nNinth\n')),
    [],
  );
  await until(() => pid !== undefined && !alive(pid), 'the program to end');
});

test('what a program found in a file no page shows follows the file, and the files of its language, on disk', async () => {
  const said = language('Followed', ['--named']);
  const to = heard();
  const host = hostOf(root, to);
  const found = (): boolean => !!to.found.get('Followed')?.get('left.tl');
  await writeFile(join(root, 'left.tl'), 'odd\n');
  await call(said, 'opened', { file: 'left.tl', text: 'odd\n', version: 1 }, host);
  await until(found, 'the finding');
  await call(said, 'closed', { file: 'left.tl' }, host);
  /* another file of the language changed: this one is looked at again, as it is on disk */
  await writeFile(join(root, 'left.tl'), 'fine\n');
  to.changed?.(['a.tl']);
  await until(() => !found(), 'the finding to go');
  /* and one that is gone has nothing wrong */
  await writeFile(join(root, 'left.tl'), 'odd\n');
  await call(said, 'opened', { file: 'left.tl', text: 'odd\n', version: 2 }, host);
  await until(found, 'the finding of the file opened again');
  await call(said, 'closed', { file: 'left.tl' }, host);
  await rm(join(root, 'left.tl'));
  to.changed?.(['left.tl']);
  await until(() => !found(), 'the finding of a file that is gone to go');
});
