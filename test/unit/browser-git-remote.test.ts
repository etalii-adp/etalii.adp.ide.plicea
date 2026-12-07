/* The rows of the browser runner that reach the repository (etalii.adp spec 105, contracts/browser-git.md, `clone` and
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
import { browserRunner, NOT_HERE } from '../../src/client/clone-worker/runner';
import { GitRefused, runGit } from '../../src/service/workspace/git/run';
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

const runner = () =>
  browserRunner({ fs, http, address: ADDRESS, through: served.url, headers: { Origin: ORIGIN }, utc });

test('the published repository is cloned one commit deep through the relay, and its log is what git prints', async () => {
  const dir = join(into, 'plicea');
  await runner()(into, 'clone', [ADDRESS, dir, '']);
  assert.equal(fs.readFileSync(join(dir, 'notes.md'), 'utf8'), 'version 2\n');
  assert.equal((await runner()(dir, 'remoteAddress', ['origin', false])).out, `${ADDRESS}\n`);
  const ours = await runner()(dir, 'log', [50, 0, '', '']);
  const theirs = await runGit(dir, 'log', 50, 0, '', '');
  assert.equal(ours.out, theirs.out);
  assert.equal(ours.out.split('\0').filter(Boolean).length, 1);
  assert.equal((await runner()(dir, 'status', [''])).out, (await runGit(dir, 'status', '')).out);
});

test('a fetch brings a newer publication, one commit deep', async () => {
  const dir = join(into, 'plicea');
  const run = gitIn(source);
  await writeFile(join(source, 'notes.md'), 'version 3\n');
  run('-c', 'commit.gpgsign=false', 'commit', '--quiet', '-am', 'version 3');
  const newest = run('rev-parse', 'HEAD').trim();
  served.standIn.update();
  await runner()(dir, 'fetch', ['origin']);
  assert.equal(
    execFileSync('git', ['rev-parse', 'refs/remotes/origin/develop'], { cwd: dir, encoding: 'utf8' }).trim(),
    newest,
  );
  assert.equal((await runner()(dir, 'refs', [])).out, (await runGit(dir, 'refs')).out);
});

test('nothing but the published repository is cloned or fetched', async () => {
  await assert.rejects(
    runner()(into, 'clone', ['https://github.com/someone/else.git', join(into, 'else'), '']),
    (error: GitRefused) => error.words === NOT_HERE,
  );
  assert.equal(fs.existsSync(join(into, 'else')), false);
});
