/* Files checked beside the service (src/core/service/workspace/checks/): what a tool finds in a file is the same
   wherever it is checked, also with a file beside it; a check that does not end is stopped and said, and holds up no
   other for longer than a moment; and where no worker starts, files are checked in the service's own thread. */
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mock, test } from 'node:test';
import '../support/with-test-tools';
import { present } from '../../src/core/platform/present';
import { provideTools, userTools, type LoadedCode } from '../../src/core/loader/set';
import type { StartWorker } from '../../src/core/platform/service/tool-work';
import type { CheckResult } from '../../src/core/service/workspace/checks/check-job';
import { askCheck, CHECK_LIMIT_MS, CheckStopped, checksApart } from '../../src/core/service/workspace/checks/ask-check';
import { CheckLanes } from '../../src/core/service/workspace/checks/check-lanes';
import { work } from '../../src/core/service/workspace/checks/worker/check-work';
import { FileChecks } from '../../src/core/service/workspace/project/file-checks';
import { offerToolWorkers } from '../../src/core/service/workspace/tools/tool-workers';
import { GIVEN } from '../../src/core/service/workspace/tools/tools-given';
import { standIn } from '../support/stand-in';

const KIND = { name: 'test-note', type: 'adp/test-note' };
const TESTS = userTools();
/* a version of a tool whose check says what it was given, and never answers for a file that says so */
const CODE = `
const checks = async ({ text, document, beside }) =>
  text.includes('never') ? new Promise(() => undefined) : [text, String(document.title), (await beside?.('b.txt')) ?? 'nothing'];
const service = { checks };
const reads = document => ('title' in document ? undefined : 'it has no title');
export { service, reads };
`;
const loaded: LoadedCode = { tool: 'test-note', key: 'test-note@9#check-apart', text: () => Promise.resolve(CODE) };
provideTools({
  ...GIVEN,
  user: TESTS,
  loaded: [loaded],
  checking: { worker: 'checks-program.js', text: () => 'export default {"tools":[],"said":{}};' },
});

/* workers that do the work in the thread of the test, and how many of them ended */
let ended = 0;
const working: StartWorker = (_source, heard) =>
  Promise.resolve({
    post: word => {
      void Promise.resolve(work.run(structuredClone(word.request))).then(answer => {
        heard.answered({ id: word.id, answer });
      });
    },
    end: () => {
      ended++;
    },
  });
const text = (title: string): string => JSON.stringify({ title });
const turns = async (): Promise<void> => {
  for (let turn = 0; turn < 20; turn++) {
    await new Promise(done => setImmediate(done));
  }
};

test('a file is checked in the worker by the version of its tool that runs, with the files beside it', async () => {
  offerToolWorkers(working);
  const asked: string[] = [];
  const beside = {
    beside: (path: string) => {
      asked.push(path);
      return Promise.resolve('what is beside it');
    },
    besideBytes: () => Promise.resolve(undefined),
  };
  const job = { name: 'a.note', text: text('One'), strict: true };
  assert.deepEqual(await askCheck(KIND, job, beside), { found: [text('One'), 'One', 'what is beside it'] });
  assert.deepEqual(asked, ['b.txt']);
  assert.deepEqual(await askCheck(KIND, job), { found: [text('One'), 'One', 'nothing'] });
  assert.deepEqual(await askCheck(KIND, { ...job, text: '{}' }), {
    fault: 'It is not what its tool reads: it has no title.',
    found: [],
  });
  assert.match((await askCheck(KIND, { ...job, text: 'no JSON' })).fault ?? '', /^It is not JSON: /);
});

test('a check that does not end is stopped with its worker, and the next is done by another', async () => {
  offerToolWorkers(working);
  const before = ended;
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const endless = askCheck(KIND, { name: 'a.note', text: text('never') }).then(
      () => undefined,
      (error: unknown) => error,
    );
    await turns();
    mock.timers.tick(0);
    await turns();
    mock.timers.tick(CHECK_LIMIT_MS);
    const stopped = await endless;
    assert.ok(stopped instanceof CheckStopped);
    assert.equal(stopped.message, 'it took longer than 20 seconds and was stopped');
  } finally {
    mock.timers.reset();
  }
  assert.ok(checksApart());
  assert.equal(ended, before + 1);
  assert.deepEqual(await askCheck(KIND, { name: 'a.note', text: text('Two') }), {
    found: [text('Two'), 'Two', 'nothing'],
  });
});

test('a check that takes long holds up the others for a moment, the last that is asked goes first, and no more than three go on at once', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  try {
    const lanes = new CheckLanes();
    const begun: string[] = [];
    const ends = new Map<string, () => void>();
    const check = (name: string): Promise<void> =>
      lanes.in(lane => {
        begun.push(`${name} in ${lane}`);
        return new Promise(done => ends.set(name, done));
      });
    const all = ['one', 'four', 'three', 'two'].map(check);
    assert.deepEqual(begun, ['one in 0']);
    mock.timers.tick(499);
    assert.equal(begun.length, 1);
    mock.timers.tick(1);
    assert.deepEqual(begun, ['one in 0', 'two in 1']);
    mock.timers.tick(5000);
    assert.deepEqual(begun, ['one in 0', 'two in 1', 'three in 2']);
    present(ends.get('two'), 'two')();
    await turns();
    mock.timers.tick(500);
    assert.deepEqual(begun.at(-1), 'four in 1');
    for (const end of ends.values()) {
      end();
    }
    await Promise.all(all);
  } finally {
    mock.timers.reset();
  }
});

test('a check that somebody waits for goes before the others, however long ago it was asked', async () => {
  const lanes = new CheckLanes();
  const begun: string[] = [];
  const turn = { still: () => true, wanted: false };
  const all = ['one', 'two', 'three', 'four'].map(name =>
    lanes.in(
      async () => {
        begun.push(name);
        await turns();
      },
      name === 'two' ? turn : undefined,
    ),
  );
  turn.wanted = true;
  await Promise.all(all);
  assert.deepEqual(begun, ['one', 'two', 'four', 'three']);
});

test('what waits for the checks goes on without one that takes long, and is told once it ended', async () => {
  let told = 0;
  const checks = new FileChecks(
    standIn({ kindOfType: () => KIND, kindNamed: () => KIND, checkedLater: () => (told += 1) }),
  );
  const ends: Array<(fault: undefined) => void> = [];
  Object.assign(checks.findings, { check: () => new Promise(done => ends.push(done)) });
  const read = standIn<Parameters<FileChecks['checkDocument']>[1]>({
    identity: { kind: 'adp/test-note@0.0.1', id: 'a' },
    document: {},
  });
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    checks.checkDocument('a.adp', read, () => undefined);
    checks.checkDocument('b.adp', read, () => undefined);
    let over = false;
    const settled = checks.settled().then(() => (over = true));
    mock.timers.tick(1999);
    await turns();
    /* one ended, so the other is waited for anew */
    ends[0]?.(undefined);
    await turns();
    mock.timers.tick(1999);
    await turns();
    assert.equal(over, false);
    mock.timers.tick(1);
    await settled;
    assert.equal(told, 0);
    ends[1]?.(undefined);
    await turns();
    assert.equal(told, 1);
  } finally {
    mock.timers.reset();
  }
});

test('a change waits for the checks it begins, and not for those that are still going on since the project was opened', async () => {
  const checks = new FileChecks(
    standIn({ kindOfType: () => KIND, kindNamed: () => KIND, checkedLater: () => undefined }),
  );
  const ends = new Map<string, (fault: undefined) => void>();
  Object.assign(checks.findings, { check: (path: string) => new Promise(done => ends.set(path, done)) });
  const read = standIn<Parameters<FileChecks['checkDocument']>[1]>({
    identity: { kind: 'adp/test-note@0.0.1', id: 'a' },
    document: {},
  });
  const over: string[] = [];
  checks.checkDocument('old.adp', read, () => undefined);
  const settled = checks.fromHere();
  checks.checkDocument('new.adp', read, () => undefined);
  const all = [
    settled().then(() => over.push('begun')),
    checks.settledOf('new.adp').then(() => over.push('of the file')),
    checks.settled().then(() => over.push('all')),
  ];
  await turns();
  assert.deepEqual(over, []);
  present(ends.get('new.adp'), 'new.adp')(undefined);
  await turns();
  assert.deepEqual(over.toSorted(), ['begun', 'of the file']);
  present(ends.get('old.adp'), 'old.adp')(undefined);
  await Promise.all(all);
});

test('a look at the file of a document that is an .adp of its own lets the check go on that its level began of it', async t => {
  const folder = await mkdtemp(join(tmpdir(), 'check-apart-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  await writeFile(join(folder, 'a.adp'), 'kind: adp/test-note@0.0.1\n');
  const checks = new FileChecks(
    standIn({
      heldAt: new Map(),
      settles: undefined,
      kind: () => KIND,
      kindOfType: () => KIND,
      kindNamed: () => KIND,
      absolute: (path: string) => Promise.resolve(join(folder, path)),
      checkedLater: () => undefined,
    }),
  );
  let end: (fault: { why: string }) => void = () => undefined;
  Object.assign(checks.findings, { check: () => new Promise(done => (end = done)) });
  const wrong: string[] = [];
  checks.checkDocument(
    'a.adp',
    standIn<Parameters<FileChecks['checkDocument']>[1]>({
      identity: { kind: 'adp/test-note@0.0.1', id: 'a' },
      document: {},
    }),
    error => wrong.push(error.message),
  );
  await checks.check(standIn({ id: 'a', path: 'a.adp', found: { adp: true, kind: 'adp/test-note', disk: 'a.adp' } }));
  end({ why: 'It has no title.' });
  await checks.settled();
  assert.deepEqual(wrong, ['a.adp cannot be read by its tool. It has no title.']);
});

test('where no worker starts, files are checked in the thread of the service', async () => {
  offerToolWorkers(() => Promise.reject(new Error('there are none here')));
  provideTools({
    ...GIVEN,
    user: { ...TESTS, checks: { ...TESTS.checks, 'test-note': () => ['here'] } },
    checking: { worker: 'another.js' },
  });
  const found: CheckResult = await askCheck(KIND, { name: 'a.note', text: text('Three') });
  assert.deepEqual(found, { found: ['here'] });
  assert.equal(checksApart(), false);
});
