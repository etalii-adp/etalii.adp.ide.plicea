/* The remotes of a repository, changed through the rows of the program's git (etalii.adp spec 106, T002,
   contracts/git-remotes.md): added, renamed, given another address and removed as `git remote` does, and a name or an
   address that could be read as something else, or that holds a password, refused before git is started. */
// tag: real git
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runGit } from '../../src/core/git/program/run';
import { shop } from './real-shop';

const listed = (git: (...args: string[]) => string): string => git('remote', '-v').trim();

test('a remote is added, renamed, given another address and removed, each as git remote does it', async () => {
  const { repository, git } = await shop('git-remotes');
  for (const name of git('remote').split('\n').filter(Boolean)) {
    git('remote', 'remove', name);
  }
  await runGit(repository, 'remoteAdd', 'origin', 'https://github.com/someone/shop.git');
  assert.equal(
    listed(git),
    'origin\thttps://github.com/someone/shop.git (fetch)\norigin\thttps://github.com/someone/shop.git (push)',
  );
  assert.equal(
    (await runGit(repository, 'remotesWithAddresses')).out.trim(),
    listed(git),
    'the row reads what git remote -v says',
  );
  await runGit(repository, 'remoteRename', 'origin', 'upstream');
  assert.equal(git('remote').trim(), 'upstream');
  await runGit(repository, 'remoteSetUrl', 'upstream', 'git@example.com:someone/shop.git');
  assert.equal(git('remote', 'get-url', 'upstream').trim(), 'git@example.com:someone/shop.git');
  await runGit(repository, 'remoteRemove', 'upstream');
  assert.equal(git('remote').trim(), '');
});

test('a remote by a name that is taken, or one that is not there, is refused by git with its words', async () => {
  const { repository, git } = await shop('git-remotes-refused');
  for (const name of git('remote').split('\n').filter(Boolean)) {
    git('remote', 'remove', name);
  }
  await runGit(repository, 'remoteAdd', 'origin', 'https://example.com/a.git');
  await assert.rejects(runGit(repository, 'remoteAdd', 'origin', 'https://example.com/b.git'), /already exists/);
  await assert.rejects(runGit(repository, 'remoteRemove', 'nowhere'), /No such remote/i);
  assert.equal(git('remote', 'get-url', 'origin').trim(), 'https://example.com/a.git');
});

test('a name or an address that git could read as something else, or that holds a password, is refused before git starts', async () => {
  const { repository, git } = await shop('git-remotes-invalid');
  const before = listed(git);
  for (const [name, to] of [
    ['--upload-pack=touch x', 'https://example.com/a.git'],
    ['origin two', 'https://example.com/a.git'],
    ['ok', '--upload-pack=touch x'],
    ['ok', 'https://someone:secret@example.com/a.git'],
    ['ok', 'https://token@example.com/a.git'],
    ['ok', 'ext::sh -c touch% x'],
    ['ok', 'https://example.com/a.git\nfetch = x'],
  ] as const) {
    await assert.rejects(
      runGit(repository, 'remoteAdd', name, to),
      /is not a remote|not an address|password or a token/,
    );
  }
  await assert.rejects(runGit(repository, 'remoteSetUrl', 'origin', '-x'), /not an address/);
  assert.equal(listed(git), before, 'nothing changed');
});
