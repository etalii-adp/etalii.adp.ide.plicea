/* Watching a project's folder (FR-014 to FR-016, SC-006; research R11): what the system says of a folder is a hint,
   handed on a moment after the last one; a change somebody makes in a terminal is told to the pages that hold its
   level open, once and within two seconds; and where the system cannot watch, the folder is looked at every two
   seconds. */
import { nth, present } from '../../src/core/platform/present';
import './no-git';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { fromBinary } from '@bufbuild/protobuf';
import { Content, ContentChangesSchema } from '../../src/core/storage/gen/adp/storage/v1/content_pb';
import { Projects } from '../../src/core/storage/gen/adp/storage/v1/projects_pb';
import { Solution, SolutionChangesSchema } from '../../src/core/storage/gen/adp/storage/v1/solution_pb';
import { byFolder, watch, type Timing, type Watcher } from '../../src/core/service/workspace/files/watch';
import { adp, commit, tempFolder, write } from './on-disk';
import { account, program, type Page } from './program';
import { refused, wait } from './support';

/* a watcher a test speaks for: what it hints, how it fails, and whether it was stopped */
function spoken(): {
  watcher: Watcher;
  hint: (path: string | null) => void;
  fail: (error: unknown) => void;
  stopped: () => number;
} {
  let hint: (path: string | null) => void = () => undefined;
  let fail: (error: unknown) => void = () => undefined;
  let stopped = 0;
  return {
    watcher: (_folder, hints, failed) => {
      hint = hints;
      fail = failed;
      return () => {
        stopped++;
      };
    },
    hint: path => {
      hint(path);
    },
    fail: error => {
      fail(error);
    },
    stopped: () => stopped,
  };
}
const QUICK: Timing = { settleMs: 30, longestMs: 120, againMs: 60 };

test('hints are handed on together a moment after the last one, and hints that keep coming do not hold a change back', async () => {
  const handed: string[][] = [];
  const said: string[] = [];
  const by = spoken();
  const stop = watch(
    '/a/folder',
    {
      changed: paths => handed.push([...paths].sort()),
      read: () => ['docs/.', '.', 'side/.'],
      says: text => said.push(text),
    },
    QUICK,
    by.watcher,
  );
  by.hint('docs/guide.md');
  by.hint('docs/guide.md');
  by.hint('notes.md');
  /* what git keeps for itself is no part of a project */
  by.hint('.git/index.lock');
  by.hint('.git');
  /* and so is the file the program writes beside one it replaces, for the moment it is there */
  by.hint('docs/.~guide.md.4711-12.tmp');
  by.hint('.~notes.md.4711-13.tmp');
  assert.deepEqual(handed, [], 'A hint was handed on before the folder was left alone.');
  await wait(QUICK.settleMs * 3);
  assert.deepEqual(handed, [['docs/guide.md', 'notes.md']]);
  await wait(QUICK.settleMs * 3);
  assert.equal(handed.length, 1, 'What was handed on was handed on again.');

  /* a moment after the last hint, not after the first */
  by.hint('first.md');
  await wait(QUICK.settleMs * 0.7);
  by.hint('second.md');
  await wait(QUICK.settleMs * 0.7);
  assert.equal(handed.length, 1, 'A hint was handed on while more were coming.');
  await wait(QUICK.settleMs * 2);
  assert.deepEqual(handed.splice(1), [['first.md', 'second.md']]);

  /* only git's own changed, or the program's: nothing is read again */
  by.hint('.git/HEAD');
  by.hint('side/.~memo.md.4711-14.tmp');
  await wait(QUICK.settleMs * 3);
  assert.equal(handed.length, 1);
  /* a file somebody named like it, but not as the program names its own, is a file of the project */
  by.hint('docs/.~guide.md.tmp');
  await wait(QUICK.settleMs * 3);
  assert.deepEqual(handed.splice(1), [['docs/.~guide.md.tmp']]);

  /* a hint every little while, for longer than a change may wait */
  const started = Date.now();
  for (let at = 0; Date.now() - started < QUICK.longestMs * 2.5; at++) {
    by.hint(`many/${at}.md`);
    await wait(QUICK.settleMs / 3);
  }
  assert.ok(
    (handed.length as number) >= 3,
    `Hints that kept coming held the change back: it was handed on ${handed.length - 1} times.`,
  );

  /* the system names no file: every level that was read is a folder to read again */
  await wait(QUICK.settleMs * 3);
  handed.length = 0;
  by.hint(null);
  await wait(QUICK.settleMs * 3);
  assert.deepEqual(handed, [['.', 'docs/.', 'side/.']]);

  /* and once it is stopped nothing is handed on, not what was hinted just before either */
  by.hint('late.md');
  stop();
  by.hint('later.md');
  await wait(QUICK.settleMs * 3);
  assert.equal(handed.length, 1);
  assert.equal(by.stopped(), 1);
  assert.deepEqual(said, []);
});

test('a folder the system cannot watch is looked at every while, which the program says once, and what changed in it is named', async () => {
  const folder = await tempFolder('looked');
  await write(folder, {
    'notes.md': '1',
    'docs/guide.md': '1',
    'docs/gone.md': '1',
    '.git/index': '1',
    'node_modules/one/index.js': '1',
  });
  const handed: string[][] = [];
  const said: string[] = [];
  const by = spoken();
  const stop = watch(
    folder,
    {
      changed: paths => handed.push([...paths].sort()),
      read: () => ['.', 'docs/.'],
      says: text => said.push(text),
    },
    QUICK,
    by.watcher,
  );
  await wait(QUICK.againMs * 2);
  assert.deepEqual(handed, [], 'A folder that is watched was read again without a hint.');
  by.fail(new Error('ENOSPC: the limit of watched files was reached'));
  by.fail(new Error('and again'));
  assert.equal(said.length, 1);
  assert.ok(
    nth(said, 0).startsWith(
      `${folder} cannot be watched for changes (ENOSPC: the limit of watched files was reached).`,
    ),
  );
  assert.match(nth(said, 0), /looked at every 0\.06 seconds instead\.\n$/);
  assert.equal(by.stopped(), 1, 'What failed was not let go.');
  await wait(QUICK.againMs * 5);
  assert.deepEqual(
    handed,
    [['.', 'docs/.']],
    'What changed until the first look is unknown, and nothing did after it.',
  );

  /* what was handed on after a change */
  const after = async (change: () => Promise<unknown>): Promise<string[]> => {
    handed.length = 0;
    await change();
    await wait(QUICK.againMs * 6);
    return [...new Set(handed.flat())].sort();
  };
  assert.deepEqual(await after(() => writeFile(join(folder, 'docs', 'guide.md'), 'longer')), ['docs/guide.md']);
  assert.deepEqual(await after(() => rm(join(folder, 'docs', 'gone.md'))), ['docs/gone.md']);
  assert.deepEqual(await after(() => write(folder, { 'made/new.md': '1' })), ['made', 'made/new.md']);
  /* neither what git keeps for itself nor every file of a package, but that the packages are all there */
  assert.deepEqual(
    await after(() => write(folder, { '.git/index': 'longer', 'node_modules/one/index.js': 'longer' })),
    [],
  );
  assert.deepEqual(await after(() => write(folder, { 'node_modules/.package-lock.json': '{}' })), [
    'node_modules/.package-lock.json',
  ]);
  stop();
  assert.deepEqual(await after(() => writeFile(join(folder, 'notes.md'), 'longer')), []);

  /* a folder the system refuses from the start is looked at all the same */
  const from: string[][] = [];
  const refusing: Watcher = (_folder, _hint, failed) => {
    failed(new Error('EPERM'));
    return () => undefined;
  };
  const end = watch(folder, { changed: paths => from.push(paths), read: () => ['.'] }, QUICK, refusing);
  await wait(QUICK.againMs * 2.5);
  assert.deepEqual(from, [['.']]);
  end();
});

test('every folder is watched by itself: a file that was replaced, a folder that was made and one that was replaced are still watched', async here => {
  /* on Windows a folder that is watched cannot get another name, and the program does not watch that way there: it
     watches a repository as a whole (watch.ts) */
  if (process.platform === 'win32') {
    here.skip('Windows is not watched folder by folder');
    return;
  }
  const folder = join(await tempFolder('watch'), 'by-folder');
  await write(folder, { 'docs/a.md': '1', 'docs/deep/b.md': '1', 'notes.md': '1' });
  const hints: Array<string | null> = [];
  const failures: unknown[] = [];
  const stop = byFolder(
    folder,
    path => hints.push(path),
    error => failures.push(error),
  );
  /* what was hinted a moment after something was done */
  const after = async (change: () => unknown): Promise<Array<string | null>> => {
    await wait(150);
    hints.length = 0;
    await change();
    await wait(150);
    return [...new Set(hints)].sort();
  };
  assert.deepEqual(await after(() => writeFile(join(folder, 'docs', 'a.md'), '2')), ['docs/a.md']);
  assert.deepEqual(await after(() => writeFile(join(folder, 'docs', 'deep', 'b.md'), '2')), ['docs/deep/b.md']);
  assert.deepEqual(await after(() => writeFile(join(folder, 'notes.md'), '2')), ['notes.md']);

  /* a file is replaced by another under its name, as git and the program write one, and is changed after that */
  assert.deepEqual(
    await after(async () => {
      await writeFile(join(folder, 'docs', 'a.md.new'), '3');
      await rename(join(folder, 'docs', 'a.md.new'), join(folder, 'docs', 'a.md'));
    }),
    ['docs/a.md', 'docs/a.md.new'],
  );
  assert.deepEqual(await after(() => writeFile(join(folder, 'docs', 'a.md'), '4')), ['docs/a.md']);
  assert.deepEqual(await after(() => writeFile(join(folder, 'docs', 'a.md'), '5')), ['docs/a.md']);

  /* a folder is made with a file in it before anybody can watch it: both are hinted, and what changes in it later */
  assert.deepEqual(
    await after(() => {
      mkdirSync(join(folder, 'docs', 'made', 'under'), { recursive: true });
      writeFileSync(join(folder, 'docs', 'made', 'c.md'), '1');
      writeFileSync(join(folder, 'docs', 'made', 'under', 'd.md'), '1');
    }),
    ['docs/made', 'docs/made/c.md', 'docs/made/under', 'docs/made/under/d.md'],
  );
  assert.deepEqual(await after(() => writeFile(join(folder, 'docs', 'made', 'under', 'd.md'), '2')), [
    'docs/made/under/d.md',
  ]);

  /* a folder gets another name: what changes in it is hinted under the name it has now */
  assert.deepEqual(
    (await after(() => rename(join(folder, 'docs'), join(folder, 'texts')))).filter(path => !path?.includes('/')),
    ['docs', 'texts'],
  );
  assert.deepEqual(await after(() => writeFile(join(folder, 'texts', 'deep', 'b.md'), '3')), ['texts/deep/b.md']);

  /* a folder is replaced by another under its name */
  await after(async () => {
    await rename(join(folder, 'texts', 'deep'), join(folder, 'texts', 'was-deep'));
    mkdirSync(join(folder, 'texts', 'deep'));
    writeFileSync(join(folder, 'texts', 'deep', 'e.md'), '1');
  });
  assert.deepEqual(await after(() => writeFile(join(folder, 'texts', 'deep', 'e.md'), '2')), ['texts/deep/e.md']);
  assert.deepEqual(await after(() => writeFile(join(folder, 'texts', 'was-deep', 'b.md'), '4')), [
    'texts/was-deep/b.md',
  ]);

  /* a folder that is gone is let go, and nothing is hinted once it is stopped */
  assert.ok((await after(() => rm(join(folder, 'texts', 'made'), { recursive: true }))).includes('texts/made'));
  stop();
  assert.deepEqual(await after(() => writeFile(join(folder, 'notes.md'), '3')), []);
  assert.deepEqual(failures, []);
});

const MD = 'kind: adp/document-markdown@0.0.1';
const SHOP = {
  '.adp': adp('root0000', 'Shop', 'structure-solution', [
    'id: docs0000, folder: docs',
    'id: side0000, folder: side',
    `id: note0000, file: notes.md, name: "Notes", ${MD}`,
  ]),
  '.gitignore': '.user.adp\n',
  '.gitattributes': '.adp text eol=lf merge=union\n',
  'notes.md': '# Notes\n',
  'docs/.adp': adp('docs0000', 'Docs', 'structure-area', [`id: guid0000, file: guide.md, name: "Guide", ${MD}`]),
  'docs/guide.md': '# Guide\n',
  'side/.adp': adp('side0000', 'Side', 'structure-group', [`id: memo0000, file: memo.md, name: "Memo", ${MD}`]),
  'side/memo.md': '# Memo\n',
};
/* a page on a shop in a clone, with the level of Docs open and the level of Side closed */
async function shop(watching?: { watcher?: Watcher; timing?: Timing }, says?: (text: string) => void) {
  const folder = join(await tempFolder('watch'), 'shop');
  await write(folder, SHOP);
  const git = commit(folder);
  const { workspace } = await program({ watching, says });
  const page = await account(workspace, 'Dana Lee', 'dana@example.test');
  const projectId = present((await page.wire.call(Projects.method.add, { folder })).project, 'its project').id;
  await page.wire.call(Projects.method.open, { projectId });
  await page.wire.call(Solution.method.read, { projectId });
  await page.wire.call(Solution.method.expand, { projectId, itemId: 'docs0000' });
  return {
    folder,
    git,
    workspace,
    page,
    projectId,
    close: () => {
      page.wire.close();
      workspace.opened.close();
    },
  };
}
interface Told {
  store: string;
  upserted: string[];
  removed: string[];
  stale: string[];
}
/* what a page was told of the hierarchy and of the documents since a moment, in words */
const toldSince = (page: Page, from: number): Told[] =>
  page.events.slice(from).flatMap((event): Told[] => {
    if (event.store === 'Solution') {
      const changes = fromBinary(SolutionChangesSchema, event.changes);
      return [
        { store: 'Solution', upserted: changes.upserted.map(item => item.name), removed: changes.removed, stale: [] },
      ];
    }
    if (event.store === 'Content') {
      return [
        { store: 'Content', upserted: [], removed: [], stale: fromBinary(ContentChangesSchema, event.changes).stale },
      ];
    }
    return [];
  });
/* Does something in the folder as in a terminal, and answers what the page was told of it and after how long. It waits
   on after the first is told, so that a change that is told twice shows. */
async function after(page: Page, change: () => Promise<unknown>, within = 2000): Promise<{ told: Told[]; ms: number }> {
  const from = page.events.length;
  const started = Date.now();
  await change();
  let ms = -1;
  while (Date.now() - started < within) {
    if (toldSince(page, from).length) {
      ms = Date.now() - started;
      break;
    }
    await wait(10);
  }
  assert.ok(ms >= 0, `Nothing was told within ${within} ms.`);
  await wait(400);
  return { told: toldSince(page, from), ms };
}

test('a change somebody makes in a terminal is told once and within two seconds, where its level is open', async () => {
  const { folder, git, page, close } = await shop();
  const longest: number[] = [];
  const told = async (change: () => Promise<unknown>): Promise<Told[]> => {
    const made = await after(page, change);
    longest.push(made.ms);
    return made.told;
  };

  /* a file is made in a level that is open: it is an item of the level, and the level counts one more */
  assert.deepEqual(await told(() => writeFile(join(folder, 'docs', 'fresh.md'), '# Fresh\n')), [
    { store: 'Solution', upserted: ['Docs', 'fresh'], removed: [], stale: [] },
  ]);
  /* the text of a file changes: whoever has it open is told that what it shows is no longer the file */
  assert.deepEqual(await told(() => writeFile(join(folder, 'docs', 'guide.md'), '# Guide\n\nMore.\n')), [
    { store: 'Content', upserted: [], removed: [], stale: ['guid0000'] },
  ]);
  /* a file gets another name, as with mv */
  const renamed = await told(() => rename(join(folder, 'docs', 'fresh.md'), join(folder, 'docs', 'fresher.md')));
  assert.deepEqual(
    renamed.map(one => [one.store, one.upserted, one.removed.length]),
    /* a file nobody entered goes by an id made from where it is, so its level holds another item */
    [['Solution', ['Docs', 'fresher'], 1]],
  );
  /* a folder with an .adp of its own is made, and is a level */
  assert.deepEqual(
    await told(async () => {
      await mkdir(join(folder, 'docs', 'deep'));
      await writeFile(join(folder, 'docs', 'deep', '.adp'), adp('deep0000', 'Deep', 'structure-group'));
    }),
    [
      { store: 'Solution', upserted: ['Docs', 'Deep'], removed: [], stale: [] },
      /* and a settings file is a file somebody may have open as text */
      { store: 'Content', upserted: [], removed: [], stale: [] },
    ],
  );
  /* a file is deleted */
  const deleted = await told(() => rm(join(folder, 'docs', 'fresher.md')));
  assert.deepEqual(
    deleted.map(one => [one.store, one.upserted, one.removed.length]),
    [['Solution', ['Docs'], 1]],
  );
  /* a level that is not open: the page is told its item is another, and not what is in it */
  assert.deepEqual(await told(() => writeFile(join(folder, 'side', 'more.md'), '# More\n')), [
    { store: 'Solution', upserted: ['Side'], removed: [], stale: [] },
  ]);
  /* git itself changes many files at once: another branch is checked out */
  git('add', '.');
  git('commit', '--quiet', '-m', 'What was made');
  const back = await told(() => {
    git('checkout', '--quiet', 'HEAD~1');
    return Promise.resolve();
  });
  assert.deepEqual(
    back.map(one => one.store),
    ['Solution', 'Content'],
    'A checkout was not told as one change of the hierarchy and one of the documents.',
  );
  assert.deepEqual(
    [nth(back, 0).upserted, nth(back, 0).removed.length, nth(back, 1).stale],
    [['Docs', 'Side'], 1, ['guid0000']],
  );
  /* git wrote another file under the name of each: what somebody changes in one after that is told all the same */
  assert.deepEqual(await told(() => writeFile(join(folder, 'docs', 'guide.md'), '# Guide\n\nAfter git.\n')), [
    { store: 'Content', upserted: [], removed: [], stale: ['guid0000'] },
  ]);

  assert.ok(Math.max(...longest) < 2000);
  /* how long it took on this system, for research R11 */
  console.log(`a change in a terminal was told after ${longest.join(', ')} ms`);
  close();
});

test('a file that is deleted and is there again is told as an item and as a document that is another: whoever had it open holds it as it was, or as a file that is not there', async () => {
  const { folder, page, projectId, close } = await shop();
  const guide = join(folder, 'docs', 'guide.md');
  const held = await page.wire.call(Content.method.read, { projectId, itemId: 'guid0000' });
  const gone = await after(page, () => rm(guide));
  assert.deepEqual(
    gone.told.map(one => [one.store, one.upserted, one.removed]),
    [['Solution', ['Docs'], ['guid0000']]],
  );
  /* asked for in that moment it is refused, and a page holds that */
  assert.equal((await refused(page.wire.call(Content.method.read, { projectId, itemId: 'guid0000' }))).code, 'gone');
  /* it is there again, and holds something else: its item is told, and that what was held of it is not what it is */
  const back = await after(page, () => writeFile(guide, '# Guide\n\nWritten anew.\n'));
  assert.deepEqual(back.told, [
    { store: 'Solution', upserted: ['Docs', 'Guide'], removed: [], stale: [] },
    { store: 'Content', upserted: [], removed: [], stale: ['guid0000'] },
  ]);
  const now = await page.wire.call(Content.method.read, { projectId, itemId: 'guid0000' });
  assert.equal(now.text, '# Guide\n\nWritten anew.\n');
  assert.notEqual(now.version, held.version);
  /* a file that was never there is told as an item alone, as before */
  const made = await after(page, () => writeFile(join(folder, 'docs', 'fresh.md'), '# Fresh\n'));
  assert.deepEqual(made.told, [{ store: 'Solution', upserted: ['Docs', 'fresh'], removed: [], stale: [] }]);
  close();
});

test('what a page saves is told once, as its own: the file the program writes beside it is no change of somebody else', async () => {
  const { page, projectId, close } = await shop();
  const guide = await page.wire.call(Content.method.read, { projectId, itemId: 'guid0000' });
  const from = page.events.length;
  const saved = await after(page, () =>
    page.wire.call(Content.method.write, {
      projectId,
      itemId: 'guid0000',
      baseVersion: guide.version,
      text: '# Guide\n\nSaved in the page.\n',
    }),
  );
  assert.deepEqual(saved.told, [{ store: 'Content', upserted: [], removed: [], stale: ['guid0000'] }]);
  /* and it names the call that made it, so the page that saved does not take it for somebody else's */
  assert.deepEqual(
    page.events
      .slice(from)
      .filter(event => event.store === 'Content' || event.store === 'Solution')
      .map(event => !!event.cause),
    [true],
  );
  close();
});

test('where the system says that something changed and not what, every level that was read is read again', async () => {
  /* Windows names no file where more changed at once than it keeps, as when git checks another branch out */
  const nameless: Watcher = (folder, hint, failed) =>
    byFolder(
      folder,
      () => {
        hint(null);
      },
      failed,
    );
  const { folder, git, page, close } = await shop({ watcher: nameless });
  const told = async (change: () => Promise<unknown>): Promise<Told[]> => (await after(page, change)).told;

  assert.deepEqual(await told(() => writeFile(join(folder, 'docs', 'fresh.md'), '# Fresh\n')), [
    { store: 'Solution', upserted: ['Docs', 'fresh'], removed: [], stale: [] },
  ]);
  assert.deepEqual(await told(() => writeFile(join(folder, 'docs', 'guide.md'), '# Guide\n\nMore.\n')), [
    { store: 'Content', upserted: [], removed: [], stale: ['guid0000'] },
  ]);
  /* a level nobody holds open shows in the level above it, which counts what is in it */
  assert.deepEqual(await told(() => writeFile(join(folder, 'side', 'more.md'), '# More\n')), [
    { store: 'Solution', upserted: ['Side'], removed: [], stale: [] },
  ]);
  /* and git changes many files at once */
  git('add', '.');
  git('commit', '--quiet', '-m', 'What was made');
  const back = await told(() => {
    git('checkout', '--quiet', 'HEAD~1');
    return Promise.resolve();
  });
  assert.deepEqual(
    back.map(one => one.store),
    ['Solution', 'Content'],
  );
  assert.deepEqual(
    [nth(back, 0).upserted, nth(back, 0).removed.length, nth(back, 1).stale],
    [['Docs', 'Side'], 1, ['guid0000']],
  );
  close();
});

test('a folder the system cannot watch is looked at every while: a change in it is told as in one that is watched', async () => {
  const said: string[] = [];
  const refusing: Watcher = (_folder, _hint, failed) => {
    failed(new Error('EPERM: operation not permitted'));
    return () => undefined;
  };
  const { folder, page, close } = await shop(
    { watcher: refusing, timing: { settleMs: 20, longestMs: 100, againMs: 150 } },
    text => said.push(text),
  );
  assert.equal(said.filter(text => text.includes('cannot be watched for changes')).length, 1);
  assert.ok(nth(said, 0).startsWith(folder), 'The program does not say which folder it cannot watch.');

  assert.deepEqual((await after(page, () => writeFile(join(folder, 'docs', 'fresh.md'), '# Fresh\n'))).told, [
    { store: 'Solution', upserted: ['Docs', 'fresh'], removed: [], stale: [] },
  ]);
  assert.deepEqual((await after(page, () => writeFile(join(folder, 'docs', 'guide.md'), '# Guide\n\nMore.\n'))).told, [
    { store: 'Content', upserted: [], removed: [], stale: ['guid0000'] },
  ]);
  assert.deepEqual(
    (await after(page, () => rm(join(folder, 'docs', 'fresh.md')))).told.map(one => one.removed.length),
    [1],
  );
  /* the root's level is open too */
  assert.deepEqual((await after(page, () => writeFile(join(folder, 'notes.md'), '# Notes, again\n'))).told, [
    { store: 'Content', upserted: [], removed: [], stale: ['note0000'] },
  ]);
  /* so is a level nobody holds open: what is wrong in its files shows in the Problems */
  assert.deepEqual(
    (await after(page, () => writeFile(join(folder, 'side', 'memo.md'), '# Memo, again\n'))).told.map(one => one.stale),
    [['memo0000']],
  );
  close();
  assert.equal(said.length, 1);
});
