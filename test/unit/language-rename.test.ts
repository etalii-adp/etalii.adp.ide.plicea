/* Renaming a name in every file that uses it (etalii.adp spec 126, FR-017, contracts/language-calls.md): `rename`
   without `apply` lists the files and changes nothing; with it they are written as one command of the person, which
   one Undo takes back; and where one of them cannot be changed nothing is, and the reason is given. With the language
   of the tests, on files beside the notes of the example. */
import '../support/with-test-tools';
import assert from 'node:assert/strict';
import { chmod, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { offerToolCalls, toolOffer } from '../../src/core/service/workspace/tool-io';
import { callsOf } from '../../src/tools/ide/ide-io/0.0.1/service/calls-of';
import { files } from '../../src/tools/ide/ide-io/0.0.1/service/public';
import { loopbackOf, networkOf, processesOf } from '../../src/tools/ide/ide-io/0.0.1/service/processes-of';
import { named, refused } from './support';
import { NOTES, page, withNotes } from '../support/stores';

const LANGUAGE = 'adp/test-language';
/* the folder of the notes, from the root of the project, which is the Atlas example */
const PROJECT = 'atlas-platform';
const FOLDER = NOTES.replace(/\/[^/]+$/, '').replace(`${PROJECT}/`, '');
const TEXTS = {
  'one.tl': 'def alpha\nuse alpha twice alpha\n',
  'two.tl': 'use alpha here\n',
  'three.tl': 'nothing of it, then alpha\n',
} as const;
interface Renamed {
  files: Array<{ file: string; changes: number }>;
  applied: boolean;
}

/* a page on the example with three files of the language of the tests, each shown to its language service */
async function shown(t: { after: (run: () => void) => void }) {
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
  const server = await withNotes();
  const folder = join(server.repository, 'examples', PROJECT, FOLDER);
  for (const [name, text] of Object.entries(TEXTS)) {
    await writeFile(join(folder, name), text);
  }
  const { project } = await page(server);
  const notes = named(project, 'Readings');
  const call = <R = unknown>(name: string, args: Record<string, unknown>): Promise<R> =>
    project.tools.call<R>(notes.id, name, args, LANGUAGE);
  for (const [name, text] of Object.entries(TEXTS)) {
    await call('opened', { file: `${FOLDER}/${name}`, text, version: 1 });
  }
  const onDisk = async (): Promise<Record<string, string>> =>
    Object.fromEntries(
      await Promise.all(
        Object.keys(TEXTS).map(async name => [name, await readFile(join(folder, name), 'utf8')] as const),
      ),
    );
  const rename = (apply: boolean) =>
    call<Renamed>('rename', { file: `${FOLDER}/one.tl`, line: 1, column: 6, to: 'omega', apply });
  return { project, folder, onDisk, rename };
}
const LISTED = [
  { file: `${FOLDER}/one.tl`, changes: 3 },
  { file: `${FOLDER}/three.tl`, changes: 1 },
  { file: `${FOLDER}/two.tl`, changes: 1 },
];

test('a rename that is not applied lists the files that would change, and changes nothing', async t => {
  const { project, onDisk, rename } = await shown(t);
  const before = project.history.undoLabel;
  assert.deepEqual(await rename(false), { files: LISTED, applied: false });
  assert.deepEqual(await onDisk(), TEXTS);
  assert.equal(project.history.undoLabel, before);
});

test('a rename that is applied changes every file as one step of the history, which one Undo takes back', async t => {
  const { project, onDisk, rename } = await shown(t);
  assert.deepEqual(await rename(true), { files: LISTED, applied: true });
  assert.deepEqual(await onDisk(), {
    'one.tl': 'def omega\nuse omega twice omega\n',
    'two.tl': 'use omega here\n',
    'three.tl': 'nothing of it, then omega\n',
  });
  assert.equal(project.history.undoLabel, 'Rename to omega');
  await project.history.undo();
  assert.deepEqual(await onDisk(), TEXTS);
  assert.notEqual(project.history.undoLabel, 'Rename to omega');
});

test('where a file among them cannot be changed nothing is changed, and the reason is given', async t => {
  const { project, folder, onDisk, rename } = await shown(t);
  const before = project.history.undoLabel;
  await chmod(join(folder, 'two.tl'), 0o444);
  const no = await refused(rename(true));
  assert.match(no.message, /two\.tl is read-only on disk\. Nothing was written\./);
  assert.deepEqual(await onDisk(), TEXTS);
  assert.equal(project.history.undoLabel, before);
});
