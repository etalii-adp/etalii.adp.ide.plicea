/* A visitor's push of their own repository from the showcase (etalii.adp spec 106, T017; FR-019, FR-020, FR-025,
   FR-026): the browser runner pushes through the relay's second passage to a stand-in of a hosting service with the
   token given for the push; a token the service refuses is not kept; one the visitor asked to remember is used again;
   forgetting takes it away; the examples' clone sends nothing. */
// tag: real git
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import http from 'isomorphic-git/http/node';
import { Credentials, memoryTokens } from '../../src/client/clone-worker/credentials';
import { browserRunner, SENDS_NOTHING } from '../../src/client/clone-worker/runner';
import { GitRefused, type GitRow, type Ran } from '../../src/service/workspace/git/run';
import { startHostingStandIn } from '../support/git-stand-in.mjs';
import { ORIGIN, relayedHost } from './relayed';
import { utcOfGit } from './git-utc';

const top = mkdtempSync(join(tmpdir(), 'browser-push-'));
after(() => rmSync(top, { recursive: true, force: true }));
const ADDRESS = 'https://github.com/dana/shop.git';
const TOKEN = 'github_pat_of_the_test';

const plain = (dir: string, ...args: string[]): string => execFileSync('git', args, { cwd: dir, encoding: 'utf8' });
async function refusal(asking: Promise<Ran>): Promise<string> {
  try {
    await asking;
  } catch (error) {
    if (error instanceof GitRefused) return error.words;
    throw error;
  }
  return assert.fail('the push went through');
}

test("a visitor's repository is pushed through the relay with the token of the push, which is kept only where asked", async () => {
  const standIn = await startHostingStandIn({ path: '/dana/shop.git', token: TOKEN });
  const passage = await relayedHost(standIn.url);
  const tokens = memoryTokens();
  const credentials = new Credentials(tokens);
  const runner = browserRunner({
    fs,
    http,
    address: 'https://github.com/etalii-adp/etalii.adp.ide.plicea.git',
    relay: passage.relay,
    credentials,
    headers: { Origin: ORIGIN },
    now: () => new Date(),
    utc: utcOfGit(),
  });
  const run = (dir: string, row: GitRow, ...values: unknown[]) => runner(dir, row, values);
  const dir = join(top, 'shop');
  try {
    fs.mkdirSync(dir);
    plain(dir, 'init', '--quiet', '--initial-branch=main');
    plain(
      dir,
      '-c',
      'user.name=Dana',
      '-c',
      'user.email=dana@example.test',
      'commit',
      '--quiet',
      '--allow-empty',
      '-m',
      'Start',
    );
    plain(dir, 'remote', 'add', 'origin', ADDRESS);

    /* no token given and none remembered */
    assert.match(await refusal(run(dir, 'pushNew', 'origin', 'main')), /A token is needed to push to GitHub/);

    /* a wrong token: the service's refusal, and nothing kept */
    await credentials.lend(ADDRESS, 'wrong', true);
    assert.match(await refusal(run(dir, 'pushNew', 'origin', 'main')), /GitHub refused the token/);
    assert.equal(tokens.kept.size, 0, 'a refused token is not kept');
    assert.throws(() => plain(standIn.bare, 'rev-parse', 'main'), 'nothing arrived');

    /* the right one, for this push only: it arrives, and the branch follows the remote */
    await credentials.lend(ADDRESS, TOKEN, false);
    await run(dir, 'pushNew', 'origin', 'main');
    assert.equal(plain(standIn.bare, 'rev-parse', 'main'), plain(dir, 'rev-parse', 'main'));
    assert.equal(plain(dir, 'rev-parse', '--abbrev-ref', '@{upstream}').trim(), 'origin/main');
    assert.equal(tokens.kept.size, 0, 'a token not to remember is gone after the push');
    assert.ok(
      standIn.requests.every(one => !one.headers.cookie),
      'no cookie reaches the service',
    );
    plain(
      dir,
      '-c',
      'user.name=Dana',
      '-c',
      'user.email=dana@example.test',
      'commit',
      '--quiet',
      '--allow-empty',
      '-m',
      'Two',
    );
    assert.match(await refusal(run(dir, 'push', 'origin', 'main', 'main', false)), /A token is needed/);

    /* remembered: the next push needs none, until it is forgotten */
    await credentials.lend(ADDRESS, TOKEN, true);
    await run(dir, 'push', 'origin', 'main', 'main', false);
    assert.equal(tokens.kept.get(ADDRESS), TOKEN);
    plain(
      dir,
      '-c',
      'user.name=Dana',
      '-c',
      'user.email=dana@example.test',
      'commit',
      '--quiet',
      '--allow-empty',
      '-m',
      'Three',
    );
    await run(dir, 'push', 'origin', 'main', 'main', false);
    assert.equal(plain(standIn.bare, 'log', '-1', '--format=%s', 'main').trim(), 'Three');
    await credentials.forgetAll();
    assert.equal(tokens.kept.size, 0);

    /* the examples' clone sends nothing, whatever token there is */
    plain(dir, 'remote', 'set-url', 'origin', 'https://github.com/etalii-adp/etalii.adp.ide.plicea.git');
    await credentials.lend(ADDRESS, TOKEN, false);
    assert.equal(await refusal(run(dir, 'push', 'origin', 'main', 'main', false)), SENDS_NOTHING);

    /* an address the showcase does not push to */
    plain(dir, 'remote', 'set-url', 'origin', 'https://example.org/dana/shop.git');
    assert.match(await refusal(run(dir, 'push', 'origin', 'main', 'main', false)), /pushes over HTTPS to GitHub/);
  } finally {
    await passage.close();
    await standIn.close();
  }
});
