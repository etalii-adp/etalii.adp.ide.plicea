/* What a tool's service tells is wrong in files as it finds it (etalii.adp spec 126, research R6): the Problems list
   it at its file, what a source says of a file replaces what it said before, and one that a check found too is
   listed once. */
import '../../../../../../test/support/with-test-tools';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tmpdir } from 'node:os';
import { offerToolCalls, toolOffer } from '../../../../../core/service/workspace/tools/tool-io';
import { callsOf } from '../service/calls-of';
import { files } from '../service/public';
import { loopbackOf, networkOf, processesOf } from '../service/processes-of';
import { ProjectTold } from '../../../../../core/service/workspace/checks/told-findings';
import { named } from '../../../../../../test/support/for-tools';
import { NOTES, page, until, withNotes } from '../../../../../../test/support/stores';
import { leading } from '../../../../../core/platform/present';

/* a file of the language of the tests, beside the notes */
const FILE = NOTES.replace(/[^/]+$/, 'reading.tl');

const LANGUAGE = 'adp/test-language';
const one = (message: string, line = 2) => ({ message, severity: 'error', line, column: 3, code: 'T1' });

test('what a service tells is listed in the Problems at its file, and replaced by what it tells next', async () => {
  const { project } = await page(await withNotes());
  const notes = named(project, 'Readings');
  const tell = (source: string, found: unknown[], forget = false): Promise<unknown> =>
    project.tools.call(notes.id, 'tell', { file: FILE, source, found: JSON.stringify(found), forget }, LANGUAGE);
  const told = () => project.status.problems.filter(problem => problem.foundBy);

  await tell('Test language', [one('first'), { ...one('aside', 5), severity: 'remark' }]);
  await until(() => told().length === 2, 'the Problems did not list what the service told');
  const [first, aside] = leading(told(), 2);
  assert.equal(first.message, 'first');
  assert.equal(first.severity, 'error');
  assert.deepEqual(first.paths, [FILE]);
  assert.equal(first.line, 2);
  assert.equal(first.column, 3);
  assert.equal(first.toolCode, 'T1');
  assert.equal(first.foundBy, 'Test language');
  assert.ok(first.item.id);
  assert.equal(aside.severity, 'info');

  await tell('Another', [one('other')]);
  await until(() => told().length === 3, 'a second source did not stand beside the first');
  await tell('Test language', [one('second')]);
  await until(
    () =>
      told()
        .map(problem => problem.message)
        .sort()
        .join() === 'other,second',
    'what a source told next did not replace what it told before',
  );
  await tell('Test language', []);
  await until(() => told().length === 1, 'a file with nothing found was not clean');
  await tell('Another', [], true);
  await until(() => told().length === 0, 'what a source told was not forgotten');
});

test('what a language service finds in a file that is shown is listed in the Problems, by its language', async t => {
  /* the program offers its tools ide-io's faces, as its entry point does on a person's own computer */
  const offered = toolOffer();
  offerToolCalls(offered, one => ({
    home: tmpdir(),
    files,
    run: processesOf(one).run,
    start: processesOf(one).start,
    locate: processesOf(one).locate,
    ask: networkOf(one).ask,
    ...callsOf(one),
    connect: loopbackOf(one).connect,
  }));
  t.after(() => {
    offerToolCalls(offered);
  });
  const { project } = await page(await withNotes());
  const notes = named(project, 'Readings');
  const call = <R = unknown>(name: string, args: Record<string, unknown>): Promise<R> =>
    project.tools.call<R>(notes.id, name, args, LANGUAGE);
  const told = () => project.status.problems.filter(problem => problem.foundBy === 'Test language');
  assert.equal((await call<{ state: string }>('state', {})).state, 'resting');
  await call('opened', { file: FILE, text: 'def alpha\nan odd line\n', version: 1 });
  const state = await call<{ state: string; why?: string }>('state', {});
  assert.equal(state.state, 'running', state.why);
  await until(() => told().length === 1, 'the Problems did not list what the language service found');
  const [odd] = leading(told(), 1);
  assert.equal(odd.message, 'This is odd.');
  assert.equal(odd.severity, 'warning');
  assert.deepEqual([odd.paths, odd.line, odd.column, odd.toolCode], [[FILE], 2, 4, 'T002']);
  await call('typed', { file: FILE, text: 'def alpha\n', version: 2 });
  await until(() => told().length === 0, 'what was put right stayed in the Problems');
});

test('the same finding told twice is kept once, and nothing is told once the project closed', async () => {
  let tellings = 0;
  const told = new ProjectTold(() => Promise.resolve(void tellings++));
  const finding = { message: 'm', severity: 'warning', line: 1, column: 1 } as const;
  told.told('tool', 'source', { 'a.tl': [finding] });
  told.told('tool', 'source', { 'a.tl': [finding] });
  told.told('other', 'source', { 'a.tl': [finding] });
  assert.equal(told.found().length, 2);
  told.forget('tool');
  assert.deepEqual(
    told.found().map(each => each.tool),
    ['other'],
  );
  await new Promise(done => setTimeout(done, 120));
  assert.equal(tellings, 1);
  told.stop();
  told.told('tool', 'source', { 'a.tl': [finding] });
  assert.equal(told.found().length, 0);
});
