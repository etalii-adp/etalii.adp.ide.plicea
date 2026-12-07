/* The remotes of a project's repository in the program (spec 106, T004): read into the snapshot with the branches
   that follow each, added, renamed, pointed elsewhere and removed by a call, each as git in a terminal says it, and
   refused where an address would be a credential or an option. */
// tag: real git
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Git } from '../../src/storage/gen/adp/storage/v1/git_pb';
import { refused } from './support';
import { opened, shop, until } from './real-shop';

test('the remotes of a project are what git says, and a call adds, renames, points and removes one as git would', async () => {
  const { folder, git } = await shop('program-remotes');
  const { call, projectId, read, told, close } = await opened(folder);
  try {
    assert.deepEqual((await read()).roots[0].remotes, []);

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
    const [remote] = (await read()).roots[0].remotes;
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
    for (const address of ['https://dana:secret@example.org/x.git', '--upload-pack=touch x', 'https://a\nb', ' '])
      await refused(call(Git.method.addRemote, { projectId, name: 'other', address }));
    await refused(call(Git.method.addRemote, { projectId, name: '', address: 'https://example.org/x.git' }));
    assert.equal(git('remote').trim(), 'upstream');

    await call(Git.method.removeRemote, { projectId, name: 'upstream' });
    assert.equal(git('remote').trim(), '');
    assert.deepEqual((await read()).roots[0].remotes, []);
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
