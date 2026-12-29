/* What a setting of a tool offers to put right, as the Settings dialog asks it (etalii.adp spec 126, FR-023 to FR-026;
   src/core/service/workspace/tools/tool-calls.ts, tool-programs.ts), with the language of the tests: the offer is said with
   its label; asked for, the fetch tells how far it is and the setting takes the program, which is in the tool's own
   folder of programs; such a program can be taken away again, and only such a one; a fetch that is cancelled or fails
   leaves nothing behind, and only one that failed is told to the Problems. */
import '../support/with-test-tools';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { NOTES, page, until, withNotes } from '../support/stores';

const TOOL = 'test-language';
const refused = (asked: Promise<unknown>): Promise<string> =>
  asked.then(
    () => assert.fail('it was not refused'),
    (error: unknown) => (error instanceof Error ? error.message : String(error)),
  );
void NOTES;

test('a setting offers to fetch its program, tells how far the fetch is, and takes what was installed', async () => {
  const { project } = await page(await withNotes());
  const none = await project.tools.found(TOOL, 'program', {});
  assert.deepEqual(none, { said: 'sample is not on this computer.', ok: false, fetches: 'Download and install' });

  const told: Array<[number, number]> = [];
  const program = await project.tools.fetch(TOOL, 'program', {}, (done, of) => told.push([done, of]));
  assert.match(program, /tools[\\/]test-language[\\/]programs[\\/]sample-1\.0[\\/]bin[\\/]sample$/);
  assert.equal(readFileSync(program, 'utf8'), '#!/bin/sh\necho sample 1.0\n');
  if (process.platform !== 'win32') {
    assert.ok(statSync(program).mode & 0o100, 'the program is not one the system runs');
  }
  const programs = dirname(dirname(dirname(program)));
  assert.deepEqual(readdirSync(programs), ['sample-1.0']);
  await until(() => told.length === 2, 'the page was not told how far the fetch is');
  assert.deepEqual(told, [
    [0, 4],
    [4, 4],
  ]);

  /* the setting takes it, and it can be taken away again */
  assert.deepEqual(await project.tools.found(TOOL, 'program', { program }), {
    said: `sample 1.0, ${program}`,
    ok: true,
    removes: true,
  });
  /* a program that was not fetched for Plicea is nobody's to take away */
  const own = await project.tools.found(TOOL, 'program', { program: process.execPath });
  assert.equal(own.removes, undefined);
  assert.match(await refused(project.tools.remove(TOOL, 'program', { program: process.execPath })), /names no program/);
  assert.match(
    await refused(project.tools.remove(TOOL, 'program', { program: join(programs, '..', '..', 'x', 'y') })),
    /names no program/,
  );
  assert.equal(existsSync(process.execPath), true);

  await project.tools.remove(TOOL, 'program', { program });
  assert.deepEqual(readdirSync(programs), []);
});

test('a fetch that is cancelled leaves nothing behind and is told to nobody; one runs at a time', async () => {
  const { project } = await page(await withNotes());
  const told: Array<[number, number]> = [];
  const running = refused(project.tools.fetch(TOOL, 'program', { how: 'slow' }, (done, of) => told.push([done, of])));
  await until(() => told.length === 1, 'the fetch did not start');
  assert.match(await refused(project.tools.fetch(TOOL, 'program', { how: 'slow' })), /is running already/);
  await project.tools.cancelFetch(TOOL, 'program');
  assert.match(await running, /cancelled/);
  assert.equal(
    project.status.problems.some(problem => problem.message.includes('Download and install')),
    false,
  );
  /* and it can be asked for again */
  const program = await project.tools.fetch(TOOL, 'program', {});
  assert.deepEqual(readdirSync(dirname(dirname(dirname(program)))), ['sample-1.0']);
  await project.tools.remove(TOOL, 'program', { program });
});

test('a fetch that fails is told to the Problems, and one whose files leave their folder installs nothing', async () => {
  const { project } = await page(await withNotes());
  assert.match(await refused(project.tools.fetch(TOOL, 'program', { how: 'fail' })), /answered 404/);
  await until(
    () =>
      project.status.problems.some(problem =>
        problem.message.includes('Download and install: files.test answered 404'),
      ),
    'the Problems did not say why the fetch failed',
  );
  assert.match(await refused(project.tools.fetch(TOOL, 'program', { how: 'escape' })), /outside|leaves|folder/i);
  /* a fetch that succeeds takes what the Problems said of the one before away */
  const program = await project.tools.fetch(TOOL, 'program', {});
  await until(
    () => !project.status.problems.some(problem => problem.message.includes('Download and install')),
    'the Problems kept what an earlier fetch failed on',
  );
  assert.deepEqual(readdirSync(dirname(dirname(dirname(program)))), ['sample-1.0']);
  await project.tools.remove(TOOL, 'program', { program });
});
