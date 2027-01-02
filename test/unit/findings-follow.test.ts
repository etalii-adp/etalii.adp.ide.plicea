/* What is wrong in a file follows every file it was found with, however that one changed and however the program hears
   of it (src/core/platform/service/follows.ts): a Markdown document names a file beside it, which is the folder it is
   in renamed, a change nothing says the name of, or one in a folder the system cannot watch. */
import './no-git';
import assert from 'node:assert/strict';
import { rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fromBinary } from '@bufbuild/protobuf';
import { ContentChangesSchema } from '../../src/core/storage/gen/adp/storage/v1/content_pb';
import { Projects } from '../../src/core/storage/gen/adp/storage/v1/projects_pb';
import { Solution } from '../../src/core/storage/gen/adp/storage/v1/solution_pb';
import { Status } from '../../src/core/storage/gen/adp/storage/v1/status_pb';
import { byFolder, type Watcher } from '../../src/core/service/workspace/files/watch';
import { present } from '../../src/core/platform/present';
import { adp, tempFolder, write } from './on-disk';
import { account, program, SILENT } from './program';
import { wait } from './support';

const MD = 'kind: adp/document-markdown@0.0.1';
const TIMING = { settleMs: 20, longestMs: 100, againMs: 100 };
const closing: Array<() => void> = [];
after(() => {
  for (const close of closing) {
    close();
  }
});

/* a project whose readme links a file of a plain folder and one of an item's folder, both there, on a page that holds
   only its first level open */
async function linked(watcher: Watcher) {
  const folder = join(await tempFolder('follow'), 'linked');
  await write(folder, {
    '.adp': adp('root0000', 'Linked', 'structure-solution', [
      'id: docs0000, folder: docs',
      `id: read0000, file: readme.md, name: "Readme", ${MD}`,
    ]),
    'readme.md': '[a](pics/a.txt) [b](docs/b.md)\n',
    'pics/a.txt': 'a\n',
    'docs/.adp': adp('docs0000', 'Docs', 'structure-area', [
      `id: bbbb0000, file: b.md, name: "B", ${MD}`,
      `id: cccc0000, file: c.md, name: "C", ${MD}`,
    ]),
    'docs/b.md': '# B\n',
    'docs/c.md': '[b](b.md)\n',
  });
  const { workspace } = await program({ watching: { watcher, timing: TIMING } });
  const page = await account(workspace, 'Dana Lee', 'dana@example.test');
  closing.push(() => {
    page.wire.close();
    workspace.opened.close();
  });
  const projectId = present((await page.wire.call(Projects.method.add, { folder })).project, 'its project').id;
  await page.wire.call(Projects.method.open, { projectId });
  await page.wire.call(Solution.method.read, { projectId });
  const broken = async (): Promise<string[]> =>
    (await page.wire.call(Status.method.read, { projectId })).problems
      .filter(one => one.message.includes('leads to'))
      .map(one => `${one.paths[0]}: ${/leads to ([^,]+),/.exec(one.message)?.[1]}`)
      .sort();
  /* waits until these links are the broken ones, and no others */
  const are = async (expected: readonly string[], what: string): Promise<void> => {
    for (let tries = 0; tries < 60; tries++) {
      if (JSON.stringify(await broken()) === JSON.stringify(expected)) {
        return;
      }
      await wait(50);
    }
    assert.deepEqual(await broken(), expected, what);
  };
  await are([], 'as it was written');
  await wait(300);
  return {
    at: (path: string) => join(folder, path),
    are,
    changed: (...paths: string[]) => workspace.opened.changed(projectId, paths),
    /* the files whoever has them open was told are others, until now */
    told: () =>
      page.events
        .filter(one => one.store === 'Content')
        .flatMap(one => fromBinary(ContentChangesSchema, one.changes).stale),
    validate: () => page.wire.call(Status.method.validate, { projectId }),
  };
}

test('a file is checked again when the folder of a file it names is renamed', async () => {
  const { at, are, changed } = await linked(SILENT);
  await rename(at('pics'), at('pix'));
  await changed('pics', 'pix');
  await are(['readme.md: pics/a.txt'], 'the plain folder renamed');
  await rename(at('pix'), at('pics'));
  await changed('pics', 'pix');
  await are([], 'and named as it was');
  await rename(at('docs'), at('dox'));
  await changed('docs', 'dox');
  await are(['readme.md: docs/b.md'], 'the folder of an item renamed');
});

test('Validate finds what changed in the files a file names, though nobody was told of it', async () => {
  const { at, are, validate } = await linked(SILENT);
  await rename(at('pics'), at('pix'));
  await validate();
  await are(['readme.md: pics/a.txt'], 'renamed');
  await rename(at('pix'), at('pics'));
  await validate();
  await are([], 'named as it was');
});

test('where the system says that something changed and not what, the files that name what changed are checked again', async () => {
  const { at, are } = await linked((folder, hint, failed) =>
    byFolder(
      folder,
      () => {
        hint(null);
      },
      failed,
    ),
  );
  await rm(at('docs/b.md'));
  await are(['docs/c.md: b.md', 'readme.md: docs/b.md'], 'taken away');
  await writeFile(at('docs/b.md'), '# B, again\n');
  await are([], 'there again');
});

test('in a folder the system cannot watch, every file is followed, in a level that is open or not', async () => {
  const { at, are } = await linked((_folder, _hint, failed) => {
    failed(new Error('EPERM'));
    return () => undefined;
  });
  await rm(at('docs/b.md'));
  await are(['docs/c.md: b.md', 'readme.md: docs/b.md'], 'taken away');
  await writeFile(at('docs/b.md'), '# B, again\n');
  await are([], 'there again');
  await writeFile(at('docs/c.md'), '[none](none.md)\n');
  await are(['docs/c.md: none.md'], 'a file of a level nobody holds open');
  await rename(at('pics'), at('pix'));
  await are(['docs/c.md: none.md', 'readme.md: pics/a.txt'], 'a plain folder renamed');
});

test('a file that changed a moment before it is checked for another one is told to whoever has it open', async () => {
  const { at, changed, told } = await linked(SILENT);
  /* both change, as with a checkout, and the system names the one the readme links first */
  await writeFile(at('docs/b.md'), '# B, another\n');
  await writeFile(at('readme.md'), '[a](pics/a.txt) [b](docs/b.md), and more\n');
  await changed('docs/b.md');
  await changed('readme.md');
  await wait(200);
  assert.deepEqual(told().sort(), ['bbbb0000', 'read0000']);
});
