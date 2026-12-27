/* Both gits answer the same (etalii.adp spec 109, FR-004, contracts/git-questions.md): every question that reads is
   asked of the git of this computer and of the browser's git, of the same repository, and the answers are compared as
   what they are, not as text. The git of the computer is the reference: where they differ, the browser's is wrong.
   Every question is in one of three lists here, compared, acting or refused, and one that is in none fails the test. */
// tag: real git
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { browserGit, NOT_HERE, SENDS_NOTHING } from '../../src/core/git/browser';
import { programGit } from '../../src/core/git/program/answers';
import { GitRefused, type GitRow } from '../../src/core/git/program/run';
import type { Git } from '../../src/core/git/port';
import { gitExample, type GitExample } from './git-example';
import { utcOfGit } from './git-utc';

let example: GitExample;
let browser: Git;
before(() => {
  example = gitExample();
  browser = browserGit({ fs, address: example.origin, utc: utcOfGit() });
});
after(() => {
  example.remove();
});

type Asked = [GitRow, ...unknown[]];
/* the questions that read, with what each is asked; `#name` is a commit of the example */
const ASKED: Asked[] = [
  ['blame', 'HEAD', 'notes.md'],
  ['blame', 'HEAD', 'docs/a.md'],
  ['blame', 'HEAD', 'side.md'],
  ['blame', '#first', 'notes.md'],
  ['blame', 'HEAD', 'nothing.md'],
  ['remotes'],
  ['remoteAddress', 'origin', false],
  ['remoteAddress', 'origin', true],
  ['remotesWithAddresses'],
  ['headBranch'],
  ['headTag'],
  ['lastCommit'],
  ['aheadBehind', 'origin/develop'],
  ['where'],
  ['status', ''],
  ['status', 'docs'],
  ['refs'],
  ['log', 50, 0, '', ''],
  ['log', 2, 1, '', ''],
  ['log', 50, 0, 'side', ''],
  ['log', 50, 0, 'v1', ''],
  ['log', 50, 0, '', 'docs'],
  ['log', 50, 0, '', 'side.md'],
  ['logAll', 50, 0, ''],
  ['logAll', 50, 0, 'docs'],
  ['timeline', 'HEAD', ''],
  ['timeline', 'HEAD', 'docs'],
  ['changes', ['#second', '#first', '#merge'], ''],
  ['changes', ['#first', '#second'], 'docs'],
  ['stoodAt', 'HEAD', 4000000000],
  ['stoodAt', 'HEAD', 5],
  ['tree', 'HEAD', ''],
  ['tree', 'v1', 'docs'],
  ['sizes', ['0123456789012345678901234567890123456789']],
  ['containing', '#first'],
  ['containing', '#merge'],
  ['show', '#first', ''],
  ['show', '#merge', ''],
  ['show', '#second', ''],
  ['show', '#second', 'docs'],
  ['show', '#second', 'side.md'],
  ['fileAt', 'HEAD', 'notes.md'],
  ['fileAt', 'v1', 'docs/a.md'],
  ['fileAt', 'v2', 'notes.md'],
  ['fileAt', 'HEAD', 'missing.md'],
  ['diff', 'v1', 'develop', ''],
  ['diff', 'v1', 'develop', 'docs'],
  /* a commit without a parent, compared with the tree that has no file in it */
  ['diff', '4b825dc642cb6eb9a060e54bf8d69288fbee4904', '#first', ''],
  ['outgoing', 'origin/develop', 'develop'],
  ['checkName', 'features/one'],
  ['patch', ['notes.md', 'added.md', 'gone.md', 'docs/b.md']],
];
/* The questions that act. Each is run by both gits on a copy of one repository, with the reading questions asked
   after, in browser-git-writes.test.ts, browser-git-push.test.ts and browser-git-remotes.test.ts. */
const ACTING: GitRow[] = [
  'remoteAdd',
  'remoteRename',
  'remoteSetUrl',
  'remoteRemove',
  'add',
  'commit',
  'commitAs',
  'restore',
  'clean',
  'forget',
  'fetch',
  'merge',
  'mergeGoing',
  'push',
  'pushNew',
  'branch',
  'switch',
  'switchDetached',
  'branchRename',
  'branchDelete',
  'cherryPick',
  'cherryPickGoing',
  'revert',
  'revertGoing',
  'reset',
  'apply',
  'resolveWith',
  'cloneBare',
  'worktree',
  'init',
  'clone',
];
/* what the browser's git does not do, and says so */
const REFUSED: Asked[] = [
  ['rebase', 'side'],
  ['rebaseGoing', 'abort'],
  ['mergePreview', 'develop', 'side'],
  ['remoteTags', 'https://github.com/etalii-adp/etalii.adp.ide.plicea'],
];
/* Asked apart: git itself refuses `check-ignore` with the literal paths the program starts it with, and the two gits
   are not one version (both below); a side of a conflict is asked in a repository that is in the middle of a merge
   (browser-git-writes.test.ts). */
const APART: GitRow[] = ['checkIgnore', 'version', 'conflictSide'];

const valueOf = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(valueOf);
  }
  return typeof value === 'string' && value.startsWith('#') ? example.ids[value.slice(1)] : value;
};
const valuesOf = (values: unknown[]): unknown[] => values.map(valueOf);

/* an answer, or the refusal in its place; bytes as the text they are, so that a difference can be read */
type Said = { answer: unknown } | { refused: true };
const said = async (asking: Promise<unknown>): Promise<Said> => {
  try {
    const answer = await asking;
    return { answer: answer instanceof Uint8Array ? Buffer.from(answer).toString('utf8') : answer };
  } catch (error) {
    if (!(error instanceof GitRefused)) {
      throw error;
    }
    return { refused: true };
  }
};
const ask = (git: Git, name: GitRow, values: unknown[]): Promise<unknown> =>
  (git[name] as (within: string, ...values: unknown[]) => Promise<unknown>)(example.repo, ...values);

test('every question that reads is answered alike by both gits', async () => {
  const failures: string[] = [];
  for (const [name, ...given] of ASKED) {
    const values = valuesOf(given);
    const theirs = await said(ask(programGit, name, values));
    const ours = await said(ask(browser, name, values));
    try {
      assert.deepEqual(ours, theirs);
    } catch {
      failures.push(
        `${name}(${JSON.stringify(values)}):\n  git:     ${JSON.stringify(theirs)}\n  browser: ${JSON.stringify(ours)}`,
      );
    }
  }
  assert.deepEqual(failures, []);
});

test('how large files are is said alike by both gits, in the order asked', async () => {
  const blobs = (await programGit.tree(example.repo, 'HEAD', '')).map(file => file.blob).reverse();
  const sizes = await programGit.sizes(example.repo, blobs);
  assert.ok(blobs.length > 2 && sizes.some(size => size > 0));
  assert.deepEqual(await browser.sizes(example.repo, blobs), sizes);
});

test('every question is compared, acts or is refused', () => {
  const listed = new Set<string>([...[...ASKED, ...REFUSED].map(([name]) => name), ...ACTING, ...APART]);
  assert.deepEqual(
    Object.keys(programGit).filter(name => !listed.has(name)),
    [],
  );
  assert.deepEqual(
    [...listed].filter(name => !(name in programGit)),
    [],
  );
  /* and the browser's git has an answer or a refusal for each */
  assert.deepEqual(Object.keys(browser).sort(), Object.keys(programGit).sort());
});

test('what the browser cannot do is refused in its words', async () => {
  for (const [name, ...given] of REFUSED) {
    await assert.rejects(ask(browser, name, valuesOf(given)), (error: GitRefused) => error.words === NOT_HERE);
  }
});

test('what is ignored is said of each path asked', async () => {
  assert.deepEqual(await browser.checkIgnore(example.repo, ['app.log', 'notes.md', 'dist/out.js']), [
    'app.log',
    'dist/out.js',
  ]);
  assert.deepEqual(await browser.checkIgnore(example.repo, ['notes.md']), []);
  /* a folder that is there is ignored by a rule for folders, as git has it */
  await fs.promises.mkdir(join(example.repo, 'dist'), { recursive: true });
  for (const each of [browser, programGit]) {
    assert.deepEqual(await each.checkIgnore(example.repo, ['dist', 'notes.md']), ['dist']);
  }
});

test("the browser's version passes what the program asks of one", async () => {
  const { tooOld } = await import('../../src/core/git/program/run');
  assert.equal(tooOld(await browser.version(example.repo)), '');
});

test('nothing is sent to the repository the examples came from', async () => {
  const there = () => execFileSync('git', ['for-each-ref'], { cwd: example.origin, encoding: 'utf8' });
  const before = there();
  const sendsNothing = (error: GitRefused) => error.words === SENDS_NOTHING;
  await assert.rejects(browser.push(example.repo, 'origin', 'develop', 'develop', false), sendsNothing);
  await assert.rejects(browser.pushNew(example.repo, 'origin', 'develop'), sendsNothing);
  assert.equal(there(), before);
});

/* A file changed to the same size in the second the index was written keeps the time the index has of it (racily
   clean, as git calls it): git compares its content and says it is modified, and so does the browser's git, as when a
   user of the online version's administration portal is locked out at once (`state: active` becomes `state: locked`). */
test('a file changed to the same size in the second of the index is modified', async () => {
  const racy = join(example.top, 'racy');
  fs.mkdirSync(racy);
  const here = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=A', '-c', 'user.email=a@example.test', ...args], {
      cwd: racy,
      encoding: 'utf8',
    });
  here('init', '--quiet', '--initial-branch=develop');
  const file = join(racy, 'user.adp');
  const second = new Date(Math.floor(Date.now() / 1000) * 1000);
  fs.writeFileSync(file, 'state: active\n');
  fs.utimesSync(file, second, second);
  here('add', '.');
  here('commit', '--quiet', '-m', 'first');
  fs.writeFileSync(file, 'state: locked\n');
  fs.utimesSync(file, second, second);
  fs.utimesSync(join(racy, '.git', 'index'), second, second);
  const fromGit = await programGit.status(racy, '');
  assert.deepEqual(
    fromGit.changed.map(change => change.path),
    ['user.adp'],
  );
  assert.deepEqual(await browser.status(racy, ''), fromGit);
});
