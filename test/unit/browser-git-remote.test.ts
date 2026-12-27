/* The questions of the browser's git that reach the repository (etalii.adp spec 105, contracts/browser-git.md, `clone` and
   `fetch`): only the published repository's address, through the relay, one commit deep; the log of such a clone is
   what git prints of it; and nothing else can be cloned. */
// tag: real git
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import http from 'isomorphic-git/http/node';
import { browserGit, NOT_HERE } from '../../src/core/git/browser';
import { programGit } from '../../src/core/git/program/answers';
import type { GitRefused } from '../../src/core/git/program/run';
import { gitIn } from './on-disk';
import { ORIGIN, relayed, type Relayed } from './relayed';
import { utcOfGit } from './git-utc';

const utc = utcOfGit();

const ADDRESS = 'https://github.com/etalii-adp/etalii.adp.ide.plicea.git';
let source: string;
let into: string;
let served: Relayed;
const commits: string[] = [];

before(async () => {
  source = await mkdtemp(join(tmpdir(), 'browser-remote-source-'));
  into = await mkdtemp(join(tmpdir(), 'browser-remote-'));
  const run = gitIn(source);
  run('init', '--quiet', '--initial-branch=develop');
  for (const n of [1, 2]) {
    await writeFile(join(source, 'notes.md'), `version ${n}\n`);
    run('add', '.');
    run('-c', 'commit.gpgsign=false', 'commit', '--quiet', '-m', `version ${n}`);
    commits.push(run('rev-parse', 'HEAD').trim());
  }
  served = await relayed(source);
});
after(async () => {
  await served.close();
  await rm(source, { recursive: true, force: true });
  await rm(into, { recursive: true, force: true });
});

const browser = () => browserGit({ fs, http, address: ADDRESS, through: served.url, headers: { Origin: ORIGIN }, utc });

test('the published repository is cloned one commit deep through the relay, and its log is what git answers', async () => {
  const dir = join(into, 'plicea');
  await browser().clone(into, ADDRESS, dir, '');
  assert.equal(fs.readFileSync(join(dir, 'notes.md'), 'utf8'), 'version 2\n');
  assert.equal(await browser().remoteAddress(dir, 'origin', false), ADDRESS);
  const ours = await browser().log(dir, 50, 0, '', '');
  assert.deepEqual(ours, await programGit.log(dir, 50, 0, '', ''));
  assert.equal(ours.length, 1);
  assert.deepEqual(await browser().status(dir, ''), await programGit.status(dir, ''));
});

test('a fetch brings a newer publication, one commit deep', async () => {
  const dir = join(into, 'plicea');
  const run = gitIn(source);
  await writeFile(join(source, 'notes.md'), 'version 3\n');
  run('-c', 'commit.gpgsign=false', 'commit', '--quiet', '-am', 'version 3');
  const newest = run('rev-parse', 'HEAD').trim();
  served.standIn.update();
  await browser().fetch(dir, 'origin');
  assert.equal(
    execFileSync('git', ['rev-parse', 'refs/remotes/origin/develop'], { cwd: dir, encoding: 'utf8' }).trim(),
    newest,
  );
  assert.deepEqual(await browser().refs(dir), await programGit.refs(dir));
});

test('nothing but the published repository is cloned or fetched', async () => {
  await assert.rejects(
    browser().clone(into, 'https://github.com/someone/else.git', join(into, 'else'), ''),
    (error: GitRefused) => error.words === NOT_HERE,
  );
  assert.equal(fs.existsSync(join(into, 'else')), false);
});
