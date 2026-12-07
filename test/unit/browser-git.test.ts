/* The browser runner against git itself (etalii.adp spec 105, T012, contracts/browser-git.md): every row the browser
   answers prints what git prints for the same arguments in the same repository, every row it cannot do is refused with
   its words, and nothing is ever sent. The repository is made by git with fixed times, so that the commits are the
   same on every run; git answers every row first, and then the runner is asked the same of the same folder. */
// tag: real git
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { browserRunner, NOT_HERE, SENDS_NOTHING } from '../../src/client/clone-worker/runner';
import { GitRefused, runGit, type GitRow, type Ran } from '../../src/service/workspace/git/run';
import { utcOfGit } from './git-utc';

const utc = utcOfGit();

const top = mkdtempSync(join(tmpdir(), 'browser-git-'));
const repo = join(top, 'repo');
const origin = join(top, 'origin.git');
after(() => rmSync(top, { recursive: true, force: true }));

let time = Date.parse('2026-01-01T09:00:00Z') / 1000;
function git(...args: string[]): string {
  time += 3600;
  return execFileSync(
    'git',
    ['-c', 'user.name=A Maker', '-c', 'user.email=maker@example.test', '-c', 'core.autocrlf=false', ...args],
    {
      cwd: repo,
      encoding: 'utf8',
      env: { ...process.env, GIT_AUTHOR_DATE: `${time} +0100`, GIT_COMMITTER_DATE: `${time} +0100` },
    },
  ).trim();
}
const write = (path: string, text: string) => {
  fs.mkdirSync(join(repo, path, '..'), { recursive: true });
  writeFileSync(join(repo, path), text);
};
const ids: Record<string, string> = {};

/* A history with a folder, a branch merged back, a tag of each kind, a remote that is one commit ahead, and every kind
   of change: modified, staged and modified again, deleted, added, renamed, untracked and ignored. */
before(() => {
  fs.mkdirSync(repo);
  git('init', '--quiet', '--initial-branch=develop');
  write('notes.md', 'one\n');
  write('docs/a.md', 'alpha\n');
  write('old.md', 'moving\n');
  write('gone.md', 'going\n');
  write('.gitignore', 'dist/\n*.log\n');
  git('add', '.');
  git('commit', '--quiet', '-m', 'first\n\nwith a body');
  ids.first = git('rev-parse', 'HEAD');
  git('tag', 'v1');
  write('docs/b.md', 'beta\n');
  git('add', '.');
  git('commit', '--quiet', '-m', 'second');
  ids.second = git('rev-parse', 'HEAD');
  git('switch', '--quiet', '-c', 'side');
  write('side.md', 'side\n');
  git('add', '.');
  git('commit', '--quiet', '-m', 'on the side');
  git('switch', '--quiet', 'develop');
  write('notes.md', 'one\ntwo\n');
  git('commit', '--quiet', '-am', 'third');
  git('merge', '--quiet', '--no-ff', '--no-edit', 'side');
  ids.merge = git('rev-parse', 'HEAD');
  git('tag', '-a', 'v2', '-m', 'version two');
  execFileSync('git', ['clone', '--quiet', '--bare', repo, origin]);
  git('remote', 'add', 'origin', origin);
  git('fetch', '--quiet', 'origin');
  git('branch', '--quiet', '--set-upstream-to=origin/develop', 'develop');
  /* the remote is one commit ahead, and develop one of its own */
  const other = join(top, 'other');
  execFileSync('git', ['clone', '--quiet', origin, other]);
  writeFileSync(join(other, 'theirs.md'), 'theirs\n');
  execFileSync('git', ['-c', 'user.name=B', '-c', 'user.email=b@example.test', 'add', '.'], { cwd: other });
  execFileSync('git', ['-c', 'user.name=B', '-c', 'user.email=b@example.test', 'commit', '--quiet', '-m', 'theirs'], {
    cwd: other,
    env: { ...process.env, GIT_AUTHOR_DATE: `${time + 60} +0000`, GIT_COMMITTER_DATE: `${time + 60} +0000` },
  });
  execFileSync('git', ['push', '--quiet', 'origin', 'develop'], { cwd: other });
  git('fetch', '--quiet', 'origin');
  write('docs/a.md', 'alpha\nmore\n');
  git('commit', '--quiet', '-am', 'fourth');
  /* the changes */
  write('notes.md', 'one\ntwo\nthree\n');
  write('docs/b.md', 'beta\nstaged\n');
  git('add', 'docs/b.md');
  write('docs/b.md', 'beta\nstaged\nand more\n');
  fs.rmSync(join(repo, 'gone.md'));
  write('added.md', 'added\n');
  git('add', 'added.md');
  git('mv', 'old.md', 'docs/moved.md');
  write('loose.md', 'loose\n');
  write('docs/deep/loose.md', 'deep\n');
  write('dist/out.js', 'built\n');
  write('app.log', 'log\n');
  write('docs/x.log', 'log\n');
});

type Asked = [GitRow, ...unknown[]];
const ASKED: Asked[] = [
  ['remotes'],
  ['remoteAddress', 'origin', false],
  ['remoteAddress', 'origin', true],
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
const valuesOf = (values: unknown[]) =>
  values.map(value => (typeof value === 'string' && value.startsWith('#') ? ids[value.slice(1)] : value));

interface Said {
  out?: string;
  code: number | null;
  refused?: string;
}
const said = async (asking: Promise<Ran>): Promise<Said> => {
  try {
    const ran = await asking;
    return { out: ran.out, code: ran.code };
  } catch (error) {
    if (!(error instanceof GitRefused)) throw error;
    return { code: error.code, refused: error.words };
  }
};

test('every reading row prints what git prints', async () => {
  const fromGit: Said[] = [];
  for (const [name, ...values] of ASKED)
    fromGit.push(await said((runGit as (...a: unknown[]) => Promise<Ran>)(repo, name, ...valuesOf(values))));
  const runner = browserRunner({ fs, address: origin, utc });
  const failures: string[] = [];
  for (const [n, [name, ...values]] of ASKED.entries()) {
    /* `show` of HEAD~1 is asked by its commit, as the program asks it */
    const given = name === 'show' && values[0] === 'HEAD~1' ? [git('rev-parse', 'HEAD~1'), ''] : valuesOf(values);
    if (name === 'show' && values[0] === 'HEAD~1')
      fromGit[n] = await said(runGit(repo, 'show', given[0] as string, ''));
    const ours = await said(runner(repo, name, given));
    const theirs = fromGit[n];
    const same = ours.code === theirs.code && ours.out === theirs.out && !ours.refused === !theirs.refused;
    if (!same)
      failures.push(
        `${name}(${JSON.stringify(given)}):\n  git:    ${JSON.stringify(theirs)}\n  runner: ${JSON.stringify(ours)}`,
      );
  }
  assert.deepEqual(failures, []);
});

/* git itself refuses `check-ignore` with the literal paths the program starts it with, and no reader asks it: the
   runner says what git says without them */
test('what is ignored is said of each path asked', async () => {
  const runner = browserRunner({ fs, address: origin, utc });
  assert.deepEqual(await said(runner(repo, 'checkIgnore', [['app.log', 'notes.md', 'dist/out.js']])), {
    out: 'app.log\0dist/out.js\0',
    code: 0,
  });
  assert.deepEqual(await said(runner(repo, 'checkIgnore', [['notes.md']])), { out: '', code: 1 });
});

test('the version passes what the program asks of one', async () => {
  const { tooOld } = await import('../../src/service/workspace/git/run');
  const ran = await browserRunner({ fs, address: origin, utc })(repo, 'version', []);
  assert.match(ran.out, /^git version 2\.47\.0 \(isomorphic-git \d+\.\d+\.\d+\)\n$/);
  assert.equal(tooOld(ran.out), '');
});

test('what the showcase cannot do is refused in words, and nothing is sent', async () => {
  const runner = browserRunner({ fs, address: origin, utc });
  for (const name of ['rebase', 'rebaseGoing', 'revert', 'revertGoing', 'blame', 'mergePreview'] as GitRow[])
    await assert.rejects(runner(repo, name, []), (error: GitRefused) => error.words === NOT_HERE);
  const remote = () => execFileSync('git', ['for-each-ref'], { cwd: origin, encoding: 'utf8' });
  const before = remote();
  for (const name of ['push', 'pushNew'] as GitRow[])
    await assert.rejects(
      runner(repo, name, ['origin', 'develop', '', false]),
      (error: GitRefused) => error.words === SENDS_NOTHING,
    );
  assert.equal(
    execFileSync('git', ['rev-parse', 'develop'], { cwd: origin, encoding: 'utf8' }).trim() === before,
    false,
  );
});

/* A file changed to the same size in the second the index was written keeps the time the index has of it (racily
   clean, as git calls it): git compares its content and says it is modified, and so does the runner, as when a user of
   the showcase's administration portal is locked out at once (`state: active` becomes `state: locked`). */
test('a file changed to the same size in the second of the index is modified', async () => {
  const racy = join(top, 'racy');
  fs.mkdirSync(racy);
  const here = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=A', '-c', 'user.email=a@example.test', ...args], {
      cwd: racy,
      encoding: 'utf8',
    });
  here('init', '--quiet', '--initial-branch=develop');
  const file = join(racy, 'user.adp');
  const second = new Date(Math.floor(Date.now() / 1000) * 1000);
  writeFileSync(file, 'state: active\n');
  fs.utimesSync(file, second, second);
  here('add', '.');
  here('commit', '--quiet', '-m', 'first');
  writeFileSync(file, 'state: locked\n');
  fs.utimesSync(file, second, second);
  fs.utimesSync(join(racy, '.git', 'index'), second, second);
  const fromGit = (await runGit(racy, 'status', '')).out;
  const ours = (await browserRunner({ fs, address: origin, utc })(racy, 'status', [''])).out;
  assert.match(fromGit, /1 \.M .* user\.adp/);
  assert.equal(ours, fromGit);
});
