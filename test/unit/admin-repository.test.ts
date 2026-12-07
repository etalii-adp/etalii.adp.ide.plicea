/* The details of git the administrator sees of a repository (spec 101, FR-031, FR-034, FR-035; research R13; T043):
   its remotes with their addresses, what is checked out, the last commit, ahead and behind, how many files are changed
   and its branches; an address without what authenticates; and a folder that holds no repository says so. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { detailsOf, shownAddress } from '../../src/backend/workspace/admin/repository';
import { commit, gitIn, tempFolder, write } from './on-disk';

/* made for the run, so that no file of the repository holds what looks like a secret */
const SECRET = `tok${Math.random().toString(36).slice(2, 12)}`;

test('an address shows without the name, the password and the token it carries', () => {
  const shown: [string, string][] = [
    /* the web: a name is often a token, so nothing before the host stays */
    [`https://dana:${SECRET}@git.example.com/team/shop.git`, 'https://git.example.com/team/shop.git'],
    [`https://${SECRET}@git.example.com/team/shop.git`, 'https://git.example.com/team/shop.git'],
    [`https://dana:${SECRET}@git.example.com:8443/team/shop.git`, 'https://git.example.com:8443/team/shop.git'],
    [`http://x-access-token:${SECRET}@git.example.com/shop`, 'http://git.example.com/shop'],
    [
      `https://git.example.com/team/shop.git?private_token=${SECRET}#${SECRET}`,
      'https://git.example.com/team/shop.git',
    ],
    ['https://git.example.com/team/shop.git', 'https://git.example.com/team/shop.git'],
    /* ssh: the name is who git signs in as and no secret, a password is one */
    ['ssh://git@git.example.com/team/shop.git', 'ssh://git@git.example.com/team/shop.git'],
    ['ssh://git@git.example.com:2222/team/shop.git', 'ssh://git@git.example.com:2222/team/shop.git'],
    [`ssh://git:${SECRET}@git.example.com:2222/team/shop.git`, 'ssh://git@git.example.com:2222/team/shop.git'],
    [`git+ssh://dana:${SECRET}@git.example.com/shop`, 'git+ssh://dana@git.example.com/shop'],
    /* the short form of ssh */
    ['git@git.example.com:team/shop.git', 'git@git.example.com:team/shop.git'],
    ['git.example.com:team/shop.git', 'git.example.com:team/shop.git'],
    [`dana:${SECRET}@git.example.com:team/shop.git`, 'git.example.com:team/shop.git'],
    /* any other way to a server, as the web */
    [`ftp://dana:${SECRET}@files.example.com/shop.git`, 'ftp://files.example.com/shop.git'],
    [`git://${SECRET}@git.example.com/shop.git`, 'git://git.example.com/shop.git'],
    /* a folder of the computer is as it is */
    ['/srv/git/shop.git', '/srv/git/shop.git'],
    ['C:\\git\\shop', 'C:\\git\\shop'],
    ['../shop.git', '../shop.git'],
    ['file:///srv/git/shop.git', 'file:///srv/git/shop.git'],
    /* what is no address at all shows as nothing rather than as it is */
    [`ext::sh -c "echo ${SECRET}"`, ''],
    ['', ''],
  ];
  for (const [address, expected] of shown) {
    assert.equal(shownAddress(address), expected, address.replaceAll(SECRET, '…'));
    assert.ok(!shownAddress(address).includes(SECRET));
  }
});

test('a repository says its remotes, what is checked out, its last commit, ahead and behind, its changed files and its branches', async () => {
  const home = await tempFolder('admin-repository');
  const origin = join(home, 'origin');
  await write(origin, { 'readme.md': '# Shop\n' });
  commit(origin);
  const folder = join(home, 'clone');
  gitIn(home)('clone', '--quiet', origin, folder);
  const git = gitIn(folder);
  /* behind by one, ahead by two, one file changed and one new */
  await writeFile(join(origin, 'later.md'), '# Later\n');
  gitIn(origin)('add', '.');
  gitIn(origin)('commit', '--quiet', '-m', 'Later');
  git('fetch', '--quiet');
  await writeFile(join(folder, 'one.md'), '# One\n');
  git('add', '.');
  git('commit', '--quiet', '-m', 'One');
  await writeFile(join(folder, 'two.md'), '# Two\n');
  git('add', '.');
  git('commit', '--quiet', '--date=2026-12-01T09:30:00+01:00', '-m', 'Two: the second\n\nWith more words.');
  git('branch', 'features/guide');
  await writeFile(join(folder, 'readme.md'), '# Shop\n\nChanged.\n');
  await writeFile(join(folder, 'new.md'), '# New\n');
  /* what authenticates, in every place git keeps it in a repository */
  git('remote', 'add', 'mirror', `https://dana:${SECRET}@git.example.com/team/shop.git`);
  git('remote', 'set-url', '--push', 'mirror', `ssh://git:${SECRET}@git.example.com:2222/team/shop.git`);
  git('config', 'credential.helper', `store --file=${join(home, SECRET)}`);
  git('config', 'http.extraheader', `Authorization: Bearer ${SECRET}`);
  /* an address that says nothing itself, which git's configuration rewrites into one with a token */
  git('remote', 'add', 'plain', 'https://plain.example.com/other.git');
  git('config', `url.https://${SECRET}@plain.example.com/.insteadOf`, 'https://plain.example.com/');
  assert.ok(git('remote', 'get-url', 'plain').includes(SECRET), 'git does not rewrite the address in this test');

  const details = await detailsOf(folder);
  assert.ok(details.repository);
  assert.deepEqual(details.remotes, [
    {
      name: 'mirror',
      fetch: 'https://git.example.com/team/shop.git',
      push: 'ssh://git@git.example.com:2222/team/shop.git',
    },
    { name: 'origin', fetch: origin, push: origin },
    { name: 'plain', fetch: 'https://plain.example.com/other.git', push: 'https://plain.example.com/other.git' },
  ]);
  assert.deepEqual(details.checkedOut, { kind: 'branch', name: 'main' });
  assert.deepEqual(
    { ...details.lastCommit, hash: '' },
    { hash: '', author: 'A test', date: '2026-12-01T09:30:00+01:00', subject: 'Two: the second' },
  );
  assert.equal(details.lastCommit?.hash, git('rev-parse', 'HEAD').trim());
  assert.deepEqual([details.upstream, details.ahead, details.behind], ['origin/main', 2, 1]);
  assert.equal(details.changedFiles, 2);
  assert.deepEqual(details.branches, ['features/guide', 'main']);
  assert.ok(!JSON.stringify(details).includes(SECRET), 'the details hold what authenticates');

  /* at a tag, and at a commit that has no name: no branch, and nothing ahead or behind */
  git('stash', '--quiet', '--include-untracked');
  git('tag', 'v1.0', 'HEAD~1');
  git('switch', '--quiet', '--detach', 'v1.0');
  const tagged = await detailsOf(folder);
  assert.ok(tagged.repository);
  assert.deepEqual(tagged.checkedOut, { kind: 'tag', name: 'v1.0' });
  assert.deepEqual([tagged.upstream, tagged.ahead, tagged.behind, tagged.changedFiles], ['', 0, 0, 0]);
  git('switch', '--quiet', '--detach', 'HEAD~1');
  const detached = await detailsOf(folder);
  assert.ok(detached.repository);
  assert.deepEqual(detached.checkedOut, { kind: 'commit', name: git('rev-parse', '--short', 'HEAD').trim() });
});

test('a repository with no commit yet says so, and a folder that holds no repository says that', async () => {
  const home = await tempFolder('admin-repository-none');
  const fresh = join(home, 'fresh');
  await mkdir(fresh);
  gitIn(fresh)('init', '--quiet', '--initial-branch=main');
  await writeFile(join(fresh, 'readme.md'), '# Fresh\n');
  const details = await detailsOf(fresh);
  assert.deepEqual(details, {
    repository: true,
    remotes: [],
    checkedOut: { kind: 'branch', name: 'main' },
    lastCommit: undefined,
    upstream: '',
    ahead: 0,
    behind: 0,
    changedFiles: 1,
    branches: [],
  });

  const plain = join(home, 'plain');
  await mkdir(plain);
  assert.deepEqual(await detailsOf(plain), { repository: false });
  assert.deepEqual(await detailsOf(join(home, 'not-there')), { repository: false });
  /* a folder in a repository is not that repository: the data folder around a workspace is none of the user's */
  const inside = join(fresh, 'inside');
  await mkdir(inside);
  assert.deepEqual(await detailsOf(inside), { repository: false });
});
