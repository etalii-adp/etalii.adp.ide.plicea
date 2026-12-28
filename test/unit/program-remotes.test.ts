/* The remotes of a project's repository in the program (spec 106, T004): read into the snapshot with the branches
   that follow each, added, renamed, pointed elsewhere and removed by a call, each as git in a terminal says it, and
   refused where an address would be a credential or an option. */
// tag: real git
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { gitStarts } from '../../src/core/git/program/run';
import { Git } from '../../src/core/storage/gen/adp/storage/v1/git_pb';
import { Projects } from '../../src/core/storage/gen/adp/storage/v1/projects_pb';
import { tempFolder } from './on-disk';
import { account, program, SILENT } from './program';
import { refused } from './support';
import { opened, shop, until, windowOn } from './real-shop';
import { leading, nth } from '../../src/core/platform/present';

test('the remotes of a project are what git says, and a call adds, renames, points and removes one as git would', async () => {
  const { folder, git } = await shop('program-remotes');
  const { call, projectId, read, told, close } = await opened(folder);
  try {
    assert.deepEqual(nth((await read()).roots, 0).remotes, []);

    const before = told().length;
    await call(Git.method.addRemote, { projectId, name: 'origin', address: 'https://example.org/shop.git' });
    assert.equal(git('remote', '-v').trim().split('\n')[0], 'origin\thttps://example.org/shop.git (fetch)');
    await until('every window is told of the remote', () =>
      told(before).some(snapshot => snapshot.roots[0]?.remotes.some(remote => remote.name === 'origin')),
    );

    /* a branch that follows a branch of it */
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    git('branch', '--quiet', '--set-upstream-to=origin/main');
    await call(Git.method.renameRemote, { projectId, from: 'origin', to: 'upstream' });
    assert.equal(git('config', 'branch.main.remote').trim(), 'upstream');
    await call(Git.method.setRemoteAddress, { projectId, name: 'upstream', address: 'git@example.org:shop.git' });
    const [remote] = leading(nth((await read()).roots, 0).remotes, 1);
    assert.deepEqual(
      [remote.name, remote.address, remote.pushAddress, remote.followedBy],
      ['upstream', 'git@example.org:shop.git', '', ['main']],
    );

    /* what git refuses, and what is never handed to git */
    assert.match(
      (await refused(call(Git.method.addRemote, { projectId, name: 'upstream', address: 'https://example.org/x.git' })))
        .message,
      /already exists/,
    );
    for (const address of ['https://dana:secret@example.org/x.git', '--upload-pack=touch x', 'https://a\nb', ' ']) {
      await refused(call(Git.method.addRemote, { projectId, name: 'other', address }));
    }
    await refused(call(Git.method.addRemote, { projectId, name: '', address: 'https://example.org/x.git' }));
    assert.equal(git('remote').trim(), 'upstream');

    await call(Git.method.removeRemote, { projectId, name: 'upstream' });
    assert.equal(git('remote').trim(), '');
    assert.deepEqual(nth((await read()).roots, 0).remotes, []);
    await refused(call(Git.method.removeRemote, { projectId, name: 'upstream' }));
  } finally {
    close();
  }
});

test('a push of a repository with no remote is told to define one, and one that defines it goes there and follows it', async () => {
  const { folder, git } = await shop('program-remotes-push');
  const { call, projectId, close } = await opened(folder);
  const server = mkdtempSync(join(tmpdir(), 'adp-bare-'));
  execFileSync('git', ['init', '--bare', '--quiet', server]);
  try {
    assert.match((await refused(call(Git.method.push, { projectId }))).message, /no remote yet/);
    await refused(call(Git.method.push, { projectId, define: { name: 'origin', address: '--upload-pack=touch x' } }));
    assert.equal(git('remote').trim(), '');
    const branch = git('branch', '--show-current').trim();
    const pushed = await call(Git.method.push, { projectId, define: { name: 'shop', address: server } });
    assert.match(pushed.message, /shop/);
    assert.equal(git('remote', '-v').trim().split('\n')[0], `shop\t${server} (fetch)`);
    assert.equal(git('rev-parse', '--abbrev-ref', '@{upstream}').trim(), `shop/${branch}`);
    assert.equal(
      execFileSync('git', ['rev-parse', branch], { cwd: server, encoding: 'utf8' }).trim(),
      git('rev-parse', 'HEAD').trim(),
    );
  } finally {
    close();
  }
});

/* a bare repository as a server keeps one, which refuses what is pushed while a file beside it says why */
function server(): { folder: string; refuse: (why: string) => void } {
  const folder = mkdtempSync(join(tmpdir(), 'adp-bare-'));
  execFileSync('git', ['init', '--bare', '--quiet', folder]);
  const hook = join(folder, 'hooks', 'pre-receive');
  writeFileSync(hook, '#!/bin/sh\nif [ -f "$GIT_DIR/refuse" ]; then cat "$GIT_DIR/refuse" >&2; exit 1; fi\n');
  chmodSync(hook, 0o755);
  return {
    folder,
    refuse: why => {
      writeFileSync(join(folder, 'refuse'), why);
    },
  };
}

test('a project the wizard made with a remote pushes through git, with no credential asked or kept, and a refusal quotes git', async () => {
  const { workspace, home } = await program({ watching: { watcher: SILENT } });
  const page = await account(workspace, 'Dana Lee', 'dana@example.test');
  const remote = server();
  const folder = join(await tempFolder('program-remotes-wizard'), 'shop');
  try {
    await page.wire.call(Projects.method.create, {
      name: 'Shop',
      path: folder,
      sizeId: 'console',
      remote: remote.folder,
    });
    const { projectId, call } = await windowOn(page, folder);
    const git = (...args: string[]): string => execFileSync('git', args, { cwd: folder, encoding: 'utf8' });
    assert.equal(git('remote', '-v').trim().split('\n')[0], `origin\t${remote.folder} (fetch)`);

    /* what the wizard wrote is committed, as a person does first */
    git('add', '--all');
    git('-c', 'user.name=Dana', '-c', 'user.email=dana@example.test', 'commit', '--quiet', '-m', 'Start');
    /* the first push makes the branch there, and the branch follows it */
    const before = { ...gitStarts() };
    const first = await call(Git.method.push, { projectId });
    assert.equal((gitStarts().pushNew ?? 0) - (before.pushNew ?? 0), 1, 'the first push is one pushNew');
    const branch = git('branch', '--show-current').trim();
    assert.match(first.message, new RegExp(branch));
    assert.equal(git('rev-parse', '--abbrev-ref', '@{upstream}').trim(), `origin/${branch}`);

    /* the remote refuses: git's words, and the remote's, are the answer */
    git(
      '-c',
      'user.name=Dana',
      '-c',
      'user.email=dana@example.test',
      'commit',
      '--quiet',
      '--allow-empty',
      '-m',
      'Second',
    );
    remote.refuse('denied by the policy of the stand-in');
    const no = await refused(call(Git.method.push, { projectId }));
    assert.match(no.message, /denied by the policy of the stand-in/);
    assert.equal((gitStarts().push ?? 0) - (before.push ?? 0), 1, 'the second push is one push');

    /* nothing of a credential was written to the repository, nor beside the program */
    assert.throws(() => git('config', '--get-regexp', '^credential'), 'no credential setting in the repository');
    assert.equal(existsSync(join(home, '.git-credentials')), false);
  } finally {
    page.wire.close();
    workspace.opened.close();
  }
});

test('a project made in a repository that goes somewhere keeps its remotes, which the wizard is told before it makes it', async () => {
  const { workspace } = await program({ watching: { watcher: SILENT } });
  const page = await account(workspace, 'Dana Lee', 'dana@example.test');
  const outer = await tempFolder('program-remotes-outer');
  const git = (...args: string[]): string => execFileSync('git', args, { cwd: outer, encoding: 'utf8' });
  git('init', '--quiet', '--initial-branch=main');
  git('remote', 'add', 'origin', 'https://example.org/dana/outer.git');
  git('remote', 'add', 'mirror', 'https://example.org/dana/mirror.git');
  const at = (path: string) => page.wire.call(Projects.method.readRepositoryAt, { name: 'Shop', path });

  /* a folder in it, not made yet: the repository and its remotes */
  const inside = join(outer, 'shop');
  const found = await at(inside);
  assert.equal(found.folder, outer);
  assert.deepEqual(
    found.remotes.map(remote => [remote.name, remote.address]),
    [
      ['mirror', 'https://example.org/dana/mirror.git'],
      ['origin', 'https://example.org/dana/outer.git'],
    ],
  );
  /* a folder in no repository is a repository of its own, which goes nowhere yet */
  const apart = join(await tempFolder('program-remotes-apart'), 'shop');
  assert.deepEqual([(await at(apart)).folder, (await at(apart)).remotes], ['', []]);

  /* made there with a remote all the same: the repository keeps the remotes it has, and gets no second origin */
  await page.wire.call(Projects.method.create, {
    name: 'Shop',
    path: inside,
    sizeId: 'console',
    remote: 'https://example.org/dana/other.git',
  });
  assert.equal(existsSync(join(inside, '.git')), false, 'no repository is made inside the one it is in');
  assert.equal(git('remote', 'get-url', 'origin').trim(), 'https://example.org/dana/outer.git');
  assert.deepEqual(git('remote').trim().split('\n'), ['mirror', 'origin']);
});
