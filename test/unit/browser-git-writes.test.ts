/* The questions of the browser's git that change a repository, against git itself (etalii.adp spec 105, T012 and T014): two copies of one
   repository, the one changed by git and the other by the browser's git, one by one, with the same times; after each
   git itself reads both and finds them the same, commits included, and where git refuses, the browser's git does too. */
// tag: real git
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { browserGit } from '../../src/core/git/browser';
import { programGit } from '../../src/core/git/program/answers';
import type { GitRow } from '../../src/core/git/program/run';
import { ask, said, type Said } from './git-asking';
import { utcOfGit } from './git-utc';

process.env.TZ = 'UTC';
const top = mkdtempSync(join(tmpdir(), 'browser-writes-'));
after(() => rmSync(top, { recursive: true, force: true }));
const A = join(top, 'git');
const B = join(top, 'browser');
let time = Date.parse('2026-02-01T09:00:00Z') / 1000;
const browser = browserGit({
  fs,
  address: 'https://example.test/repo.git',
  now: () => new Date(time * 1000),
  utc: utcOfGit(),
});

const plain = (dir: string, ...args: string[]): string =>
  /* git's maintenance after a commit runs on its own, in the background, and changes the folder of the objects while
     the test copies or reads the repository */
  execFileSync('git', ['-c', 'core.quotepath=false', '-c', 'maintenance.auto=false', '-c', 'gc.auto=0', ...args], {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, GIT_AUTHOR_DATE: `${time} +0000`, GIT_COMMITTER_DATE: `${time} +0000` },
  });
const write = (path: string, text: string) => {
  for (const dir of [A, B]) {
    fs.mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
};
let messages = 0;
const message = (text: string): string => {
  const file = join(top, `message-${messages++}.txt`);
  writeFileSync(file, text);
  return file;
};

function symbolic(dir: string): string {
  try {
    return plain(dir, 'symbolic-ref', '-q', 'HEAD');
  } catch {
    return '';
  }
}

/* what git itself reads of a copy: the state of every file, the branches, every commit and what HEAD is */
function stateOf(dir: string): string {
  const files: string[] = [];
  const walk = (folder: string) => {
    for (const name of fs.readdirSync(join(dir, folder)).sort()) {
      const path = folder ? `${folder}/${name}` : name;
      if (path === '.git') {
        continue;
      }
      if (fs.statSync(join(dir, path)).isDirectory()) {
        walk(path);
      } else {
        files.push(
          `${path} ${createHash('sha1')
            .update(fs.readFileSync(join(dir, path)))
            .digest('hex')}`,
        );
      }
    }
  };
  walk('');
  const own = ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD'].filter(name => fs.existsSync(join(dir, '.git', name)));
  return [
    plain(dir, 'status', '--porcelain=v2', '--branch', '--untracked-files=all'),
    plain(dir, 'for-each-ref', '--format=%(refname) %(objectname)'),
    plain(dir, 'log', '--all', '--format=%H %P %an %s'),
    plain(dir, 'cat-file', '-p', 'HEAD'),
    symbolic(dir).trim() || 'detached',
    own.join(' '),
    ...files,
  ].join('\n');
}

/* one row on both copies: by git in the one, by the browser's git in the other */
async function both(name: GitRow, ...values: unknown[]): Promise<Said> {
  time += 60;
  process.env.GIT_AUTHOR_DATE = `${time} +0000`;
  process.env.GIT_COMMITTER_DATE = `${time} +0000`;
  const fromGit = await said(() => ask(programGit, A, name, values));
  const fromRunner = await said(() => ask(browser, B, name, values));
  assert.equal(
    fromRunner.refused,
    fromGit.refused,
    `${name}: git ${JSON.stringify(fromGit)}, browser ${JSON.stringify(fromRunner)}`,
  );
  assert.equal(
    fromRunner.code,
    fromGit.code,
    `${name}: git ${JSON.stringify(fromGit)}, browser ${JSON.stringify(fromRunner)}`,
  );
  if (process.env.SHOW_FILE && stateOf(B) !== stateOf(A)) {
    for (const dir of [A, B]) {
      console.log(dir, JSON.stringify(fs.readFileSync(join(dir, process.env.SHOW_FILE), 'utf8')));
    }
  }
  assert.equal(stateOf(B), stateOf(A), `${name}(${JSON.stringify(values)})`);
  return fromGit;
}
const head = () => plain(A, 'rev-parse', 'HEAD').trim();

test('the rows that change a repository leave it as git leaves it', async () => {
  fs.mkdirSync(A);
  plain(A, 'init', '--quiet', '--initial-branch=develop');
  plain(A, 'config', 'user.name', 'A Visitor');
  plain(A, 'config', 'user.email', 'visitor@example.test');
  plain(A, 'config', 'commit.gpgsign', 'false');
  writeFileSync(join(A, 'notes.md'), 'one\ntwo\nthree\n');
  fs.mkdirSync(join(A, 'docs'));
  writeFileSync(join(A, 'docs/a.md'), 'alpha\n');
  writeFileSync(join(A, '.gitignore'), '*.log\n');
  plain(A, 'add', '.');
  plain(A, 'commit', '--quiet', '-m', 'first');
  cpSync(A, B, { recursive: true });

  /* add and commit only what is named */
  write('new.md', 'new\n');
  await both('add', ['new.md']);
  await both('commit', message('Add new\n\n  \n'), false, ['new.md']);
  write('notes.md', 'one\ntwo\nthree\nfour\n');
  write('docs/a.md', 'alpha\nbeta\n');
  await both('add', ['docs/a.md']);
  await both('commit', message('  Notes\n\n\n\nwith a body   \n'), false, ['notes.md']);
  await both('commit', message('Notes and a\n'), true, ['docs/a.md']);
  write('admin.md', 'by the program\n');
  await both('commitAs', message('By the program\n'), 'The Program', 'program@example.test', ['admin.md']);
  await both('add', ['admin.md']);
  await both('commitAs', message('By the program\n'), 'The Program', 'program@example.test', ['admin.md']);
  /* a folder names the files git knows below it: what was added and what changed, not what is untracked */
  write('docs/b.md', 'bravo\n');
  write('docs/c.md', 'charlie\n');
  write('docs/a.md', 'alpha\nbeta\ngamma\n');
  await both('add', ['docs/b.md']);
  await both('commitAs', message('A folder\n'), 'The Program', 'program@example.test', ['docs']);
  await both('commit', message('Nowhere\n'), false, ['nowhere']);
  await both('commit', message('Nothing\n'), false, ['notes.md']);
  await both('commit', message('\n\n'), false, ['notes.md']);
  await both('commit', message('No file\n'), false, []);
  await both('commit', message('Another message alone\n'), true, []);

  /* branches */
  await both('branch', 'feature', '');
  await both('branch', 'feature', '');
  await both('switch', 'feature');
  write('feature.md', 'feature\n');
  await both('add', ['feature.md']);
  await both('commit', message('Feature\n'), false, ['feature.md']);
  await both('switch', 'develop');
  await both('merge', 'feature');
  await both('merge', 'feature');
  await both('switch', 'feature');
  write('feature.md', 'feature\nmore\n');
  await both('commit', message('More feature\n'), false, ['feature.md']);
  await both('switch', 'develop');
  write('docs/a.md', 'alpha\nbeta\ngamma\n');
  await both('commit', message('Gamma\n'), false, ['docs/a.md']);
  await both('merge', 'feature');

  /* a conflict, taken from theirs and continued */
  await both('branch', 'other', '');
  write('notes.md', 'one\nTWO\nthree\nfour\n');
  await both('commit', message('Ours\n'), false, ['notes.md']);
  await both('switch', 'other');
  write('notes.md', 'one\n2\nthree\nfour\n');
  await both('commit', message('Theirs\n'), false, ['notes.md']);
  const theirs = head();
  await both('switch', 'develop');
  write('notes.md', 'one\nmine\nthree\nfour\n');
  await both('switch', 'other');
  await both('restore', ['notes.md']);
  await both('switch', 'develop');
  await both('merge', 'other');
  await both('commit', message('Too soon\n'), false, ['notes.md']);
  await both('resolveWith', 'theirs', 'notes.md');
  await both('add', ['notes.md']);
  await both('mergeGoing', 'continue');

  /* a conflict given up */
  await both('switch', 'other');
  write('notes.md', 'one\n2\nthree\nFOUR\n');
  await both('commit', message('Four\n'), false, ['notes.md']);
  await both('switch', 'develop');
  write('notes.md', 'one\n2\nthree\nfor\n');
  await both('commit', message('For\n'), false, ['notes.md']);
  await both('merge', 'other');
  await both('mergeGoing', 'abort');

  /* cherry-picks */
  await both('switch', 'other');
  write('picked.md', 'picked\n');
  await both('add', ['picked.md']);
  await both('commit', message('Picked\n'), false, ['picked.md']);
  const picked = head();
  write('notes.md', 'one\n2\nthree\nfour!\n');
  await both('commit', message('Four again\n'), false, ['notes.md']);
  const clash = head();
  await both('switch', 'develop');
  await both('cherryPick', picked);
  await both('cherryPick', clash);
  await both('cherryPickGoing', 'abort');

  /* reverts: one that takes a commit back, one in conflict that is given up, one that is left with nothing to commit,
     and one in conflict that is continued */
  await both('revert', head());
  const four = plain(A, 'log', '--format=%H', '-1', '--grep=^For$').trim();
  write('notes.md', 'one\n2\nthree\nfour?\n');
  await both('commit', message('Again\n'), false, ['notes.md']);
  await both('revert', four);
  await both('revertGoing', 'abort');
  await both('revert', four);
  await both('resolveWith', 'ours', 'notes.md');
  await both('add', ['notes.md']);
  await both('revertGoing', 'continue');
  await both('revertGoing', 'abort');
  await both('revert', four);
  await both('resolveWith', 'theirs', 'notes.md');
  await both('add', ['notes.md']);
  await both('revertGoing', 'continue');

  /* reset, detached, rename and delete */
  const before = head();
  await both('reset', 'soft', theirs);
  await both('reset', 'mixed', before);
  write('docs/a.md', 'changed\n');
  await both('reset', 'hard', before);
  await both('switchDetached', theirs);
  await both('switch', 'develop');
  await both('branchRename', 'feature', 'feature-two');
  await both('branchDelete', 'feature-two', false);
  await both('branchDelete', 'other', false);
  await both('branchDelete', 'other', true);
  await both('branchDelete', 'develop', true);

  /* taking back, forgetting and removing */
  write('notes.md', 'changed\n');
  await both('add', ['notes.md']);
  write('notes.md', 'changed again\n');
  write('loose.md', 'loose\n');
  write('staged.md', 'staged\n');
  await both('add', ['staged.md']);
  await both('restore', ['notes.md', 'staged.md']);
  await both('add', ['loose.md']);
  await both('forget', ['loose.md']);
  write('app.log', 'log\n');
  await both('clean', ['loose.md', 'app.log']);
  fs.rmSync(join(A, 'docs/a.md'));
  fs.rmSync(join(B, 'docs/a.md'));
  await both('add', ['docs/a.md']);
  await both('restore', ['docs/a.md']);
});

/* the shelved patches of each copy applied to it, git's to the one and the browser's to the other */
async function ask2(name: 'apply'): Promise<Said> {
  time += 60;
  process.env.GIT_AUTHOR_DATE = `${time} +0000`;
  process.env.GIT_COMMITTER_DATE = `${time} +0000`;
  const fromGit = await said(() => programGit[name](A, join(top, 'a.patch')));
  const fromRunner = await said(() => browser[name](B, join(top, 'b.patch')));
  assert.equal(
    fromRunner.refused,
    fromGit.refused,
    `git ${JSON.stringify(fromGit)}, browser ${JSON.stringify(fromRunner)}`,
  );
  assert.equal(stateOf(B), stateOf(A));
  return fromGit;
}

test('a shelved change comes back, merged with what changed meanwhile', async () => {
  for (const [dir, git] of [
    [A, programGit],
    [B, browser],
  ] as const) {
    writeFileSync(join(dir, 'notes.md'), `${fs.readFileSync(join(dir, 'notes.md'), 'utf8')}shelved\n`);
    writeFileSync(join(dir, 'fresh.md'), 'fresh\n');
    await git.add(dir, ['fresh.md']);
    const patch = await git.patch(dir, ['notes.md', 'fresh.md']);
    writeFileSync(join(top, `${dir === A ? 'a' : 'b'}.patch`), patch);
    await git.restore(dir, ['notes.md']);
    await git.forget(dir, ['fresh.md']);
    await git.clean(dir, ['fresh.md']);
  }
  assert.equal(stateOf(B), stateOf(A));
  /* changed meanwhile and not committed: git refuses, and so does the browser's git */
  write('notes.md', `top\n${fs.readFileSync(join(A, 'notes.md'), 'utf8')}`);
  const refused = await both('apply', join(top, 'a.patch'));
  assert.equal(refused.refused, true);
  /* committed meanwhile, elsewhere in the file: merged; in the same line: in conflict */
  await both('commit', message('Top\n'), false, ['notes.md']);
  await ask2('apply');
  await both('restore', ['notes.md', 'fresh.md']);
  await both('clean', ['fresh.md']);
  const lines = fs.readFileSync(join(A, 'notes.md'), 'utf8').split('\n');
  write('notes.md', [...lines.slice(0, -2), 'clashing', ''].join('\n'));
  await both('commit', message('Clash\n'), false, ['notes.md']);
  const clashed = await ask2('apply');
  assert.equal(clashed.refused, true);
  assert.match(String(clashed.answer), /with conflicts/);
});

/* What a question reads does not grow with the folders: read without the repository's cache, every folder of a commit
   read and checked the whole packfile again, and the online version's commit took a second more with every example. */
test('however many folders a commit has, its status reads the packfile once', async () => {
  const dir = join(top, 'packed');
  fs.mkdirSync(dir);
  plain(dir, 'init', '--quiet', '--initial-branch=main');
  for (let n = 0; n < 12; n++) {
    fs.mkdirSync(join(dir, `folder-${n}`, 'below'), { recursive: true });
    writeFileSync(join(dir, `folder-${n}`, 'below', 'notes.md'), `Notes ${n}\n`);
  }
  plain(dir, 'add', '.');
  plain(dir, '-c', 'user.name=T', '-c', 'user.email=t@e.t', 'commit', '--quiet', '-m', 'Folders');
  plain(dir, 'repack', '-a', '-d', '--quiet');
  let packs = 0;
  /* async, since isomorphic-git asks it without a path to see whether it answers with a promise */
  const readFile = async (path: string, options?: 'utf8') => {
    packs += path.endsWith('.pack') ? 1 : 0;
    return fs.promises.readFile(path, options);
  };
  const counted = browserGit({
    fs: { ...fs, promises: { ...fs.promises, readFile } } as unknown as Parameters<typeof browserGit>[0]['fs'],
    address: 'https://example.test/repo.git',
  });
  const status = (await ask(counted, dir, 'status', ['.'])) as { changed: unknown[] };
  assert.deepEqual(status.changed, []);
  assert.equal(packs, 1);
});
