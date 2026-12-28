/* A first visit to the online version where GitHub hands out nothing for a moment (etalii.adp spec 105, FR-025 to FR-027):
   the clone is asked for again, through the relay's own code, and only what goes on failing is told, in words that say
   who refused. */
// tag: real git
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import type { GitHttpResponse } from 'isomorphic-git';
import http from 'isomorphic-git/http/node';
import { reasonOf } from '../../src/core/client/worker/online';
import { patient } from '../../src/core/client/worker/patient';
import { repeated } from '../../src/core/platform/texts/repeated';
import { bringUp, type Published } from '../../src/core/client/worker/published';
import { browserGit } from '../../src/core/git/browser';
import { gitIn } from './on-disk';
import { ORIGIN, relayed, type Relayed } from './relayed';
import { standIn } from '../support/stand-in';

const ADDRESS = 'https://github.com/etalii-adp/etalii.adp.ide.plicea.git';
let source: string;
let into: string;
let served: Relayed;
let commit: string;
let visit = 0;
/* what GitHub answers the next requests, before it answers as ever */
let answers: Array<() => Response> = [];
let reached = 0;

before(async () => {
  source = await mkdtemp(join(tmpdir(), 'clone-patient-source-'));
  into = await mkdtemp(join(tmpdir(), 'clone-patient-'));
  await writeFile(join(source, 'notes.md'), 'as published\n');
  const run = gitIn(source);
  run('init', '--quiet', '--initial-branch=develop');
  run('add', '.');
  run('-c', 'commit.gpgsign=false', 'commit', '--quiet', '-m', 'As published');
  commit = run('rev-parse', 'HEAD').trim();
  served = await relayed(source, {
    fetch: (address, asked) => {
      reached++;
      const next = answers.shift();
      return next ? Promise.resolve(next()) : fetch(address, asked);
    },
  });
});
after(async () => {
  await served.close();
  await rm(source, { recursive: true, force: true });
  await rm(into, { recursive: true, force: true });
});
beforeEach(() => {
  answers = [];
  reached = 0;
});

/* a browser that was never here */
function browser(waits: readonly number[] = [1, 1, 1]): Published {
  const headers = { Origin: ORIGIN };
  const folder = join(into, String(++visit));
  return {
    fs,
    http,
    address: ADDRESS,
    through: served.url,
    headers,
    git: browserGit({ fs, http, address: ADDRESS, through: served.url, headers }),
    dir: join(folder, 'plicea'),
    record: join(folder, 'settings', 'showcase.json'),
    waits,
  };
}
const refused = (status: number) => () => new Response('no', { status });
const isCloned = async (p: Published) => {
  assert.equal((await bringUp(p, commit)).outcome, 'cloned');
  assert.equal(await readFile(join(p.dir, 'notes.md'), 'utf8'), 'as published\n');
};

test('a clone GitHub refuses or fails for a moment is asked for again, and opens', async () => {
  answers = [refused(403), refused(429), refused(503)];
  await isCloned(browser());
  assert.equal(reached, 5, 'three that failed, the references and the pack');
});

test('the pack is asked for again with what it asked for', async () => {
  const p = browser();
  let asked = 0;
  const inner = p.http;
  p.http = {
    request: request => {
      asked++;
      /* the first request is of the references; the second, of the pack, is refused */
      if (asked === 2) {
        answers = [refused(502)];
      }
      return inner.request(request);
    },
  };
  await isCloned(p);
  assert.equal(asked, 3);
});

test('what goes on failing is told, with who refused', async () => {
  const told = async (status: number) => {
    answers = Array.from({ length: 4 }, () => refused(status));
    reached = 0;
    const failure = await bringUp(browser(), commit).then(
      () => assert.fail('it opened'),
      (error: unknown) => error,
    );
    assert.equal(reached, 4, 'once, and after each wait');
    return reasonOf(failure);
  };
  assert.match(await told(403), /^GitHub hands out nothing to the relay at the moment \(403\)/);
  assert.match(await told(429), /^GitHub hands out nothing to the relay at the moment \(429\)/);
  assert.equal(await told(503), 'GitHub cannot be reached at the moment.');
  const limited = {
    data: { statusCode: 429, response: "Too many requests to Plicea's repository from this address." },
  };
  assert.match(reasonOf(limited), /^This address asked for the repository too often/);
});

test('an answer that will not change is not asked for again', async () => {
  answers = [refused(404)];
  await assert.rejects(bringUp(browser(), commit));
  assert.equal(reached, 1);
});

test('an answer that falls silent, before it starts or halfway, is given up and asked for again', async () => {
  const never = () => new Promise<never>(() => undefined);
  const body = (parts: AsyncIterable<Uint8Array>): GitHttpResponse =>
    standIn({ url: '', statusCode: 200, statusMessage: 'OK', headers: {}, body: parts });
  const whole = async function* () {
    yield new Uint8Array([1]);
    await Promise.resolve();
    yield new Uint8Array([2]);
  };
  const halfway = async function* () {
    yield new Uint8Array([1]);
    await never();
  };
  const answered = [never, () => Promise.resolve(body(halfway())), () => Promise.resolve(body(whole()))];
  const signals: Array<AbortSignal | undefined> = [];
  const asks = patient(
    {
      request: asked => {
        signals.push((asked as { signal?: AbortSignal }).signal);
        return present(answered.shift(), 'answered.shift()')();
      },
    },
    [1, 1],
    20,
  );
  const read: number[] = [];
  for await (const part of present((await asks.request({ url: 'http://localhost/' })).body, 'its body')) {
    read.push(...part);
  }
  assert.deepEqual(read, [1, 2]);
  assert.deepEqual(
    signals.map(signal => signal?.aborted),
    [true, true, false],
    'the ones given up are ended',
  );
});

test('a file that does not load is asked for again, and what went wrong last is said once the waits are over', async () => {
  let asked = 0;
  const failing = (times: number) => () => {
    asked++;
    return asked <= times ? Promise.reject(new Error(`refused ${asked}`)) : Promise.resolve('loaded');
  };
  assert.equal(await repeated(failing(2), [1, 1]), 'loaded');
  assert.equal(asked, 3);
  asked = 0;
  await assert.rejects(repeated(failing(9), [1, 1]), /refused 3/);
  assert.equal(asked, 3);
});
