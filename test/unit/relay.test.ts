/* The relay between a page and GitHub's git service (etalii.adp spec 105, contracts/relay.md; FR-014 to FR-018,
   FR-030): what it passes on, what it refuses, and that no credential crosses it in either direction. The upstream is
   a function that records what reached it; test/unit/clone-by-commit.test.ts runs a real clone through it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answers, MOST_BODY, relay, REPOSITORY, type Settings } from '../../src/collaboration-relay/handler';
import { namesIn } from '../../src/core/platform/fields';
import { nth } from '../../src/core/platform/present';
// The second passage (etalii.adp spec 106, contracts/relay-push.md) is tested at the end of this file.

const RELAY = 'https://plicea-git.example.workers.dev';
const ORIGIN = 'https://plicea.net';
const REFS = `${REPOSITORY}/info/refs?service=git-upload-pack`;
const PACK = `${REPOSITORY}/git-upload-pack`;

interface Reached {
  url: string;
  method: string;
  headers: Headers;
  body?: Uint8Array | undefined;
}

/* a relay in front of an upstream that answers `answer` and keeps what reached it */
function relayTo(answer: () => Response | Promise<Response> = () => ok(), more: Partial<Settings> = {}) {
  const reached: Reached[] = [];
  const settings: Settings = {
    upstream: 'https://github.example',
    allowedOrigins: 'https://plicea.net,https://www.plicea.net,http://localhost:*',
    fetch: (async (url: string, init: RequestInit) => {
      reached.push({
        url,
        method: init.method ?? 'GET',
        headers: new Headers(init.headers),
        body: init.body ? new Uint8Array(init.body as ArrayBuffer) : undefined,
      });
      return answer();
    }) as typeof fetch,
    ...more,
  };
  const ask = (path: string, init: RequestInit & { origin?: string | null } = {}) => {
    const headers = new Headers(init.headers);
    const origin = init.origin === undefined ? ORIGIN : init.origin;
    if (origin) {
      headers.set('Origin', origin);
    }
    return relay(new Request(`${RELAY}${path}`, { ...init, headers }), settings);
  };
  return { reached, ask };
}
const ok = (body = 'refs', type = 'application/x-git-upload-pack-advertisement') =>
  new Response(body, { status: 200, headers: { 'Content-Type': type } });

test('the list of refs is asked of GitHub at the same path, and its answer comes back to the page', async () => {
  const { reached, ask } = relayTo();
  const answer = await ask(REFS, { headers: { 'Git-Protocol': 'version=2', Accept: '*/*' } });
  assert.equal(answer.status, 200);
  assert.equal(await answer.text(), 'refs');
  assert.equal(answer.headers.get('Content-Type'), 'application/x-git-upload-pack-advertisement');
  assert.equal(answer.headers.get('Access-Control-Allow-Origin'), ORIGIN);
  assert.equal(answer.headers.get('Vary'), 'Origin');
  assert.equal(reached.length, 1);
  assert.equal(nth(reached, 0).url, `https://github.example${REFS}`);
  assert.equal(nth(reached, 0).method, 'GET');
  assert.equal(nth(reached, 0).headers.get('Git-Protocol'), 'version=2');
  assert.equal(nth(reached, 0).headers.get('Accept'), '*/*');
});

test('a request for objects is passed on with its body unchanged', async () => {
  const { reached, ask } = relayTo(() => ok('PACK', 'application/x-git-upload-pack-result'));
  const body = new TextEncoder().encode('0032want 0123456789012345678901234567890123456789\n00000009done\n');
  const answer = await ask(PACK, {
    method: 'POST',
    body,
    headers: { 'Content-Type': 'application/x-git-upload-pack-request' },
  });
  assert.equal(answer.status, 200);
  assert.equal(await answer.text(), 'PACK');
  assert.equal(nth(reached, 0).url, `https://github.example${PACK}`);
  assert.equal(nth(reached, 0).method, 'POST');
  assert.equal(nth(reached, 0).headers.get('Content-Type'), 'application/x-git-upload-pack-request');
  assert.deepEqual(nth(reached, 0).body, body);
});

test("a browser's preflight is answered by the relay itself", async () => {
  const { reached, ask } = relayTo();
  for (const path of [REFS, PACK]) {
    const answer = await ask(path, { method: 'OPTIONS' });
    assert.equal(answer.status, 204);
    assert.equal(answer.headers.get('Access-Control-Allow-Origin'), ORIGIN);
    assert.match(answer.headers.get('Access-Control-Allow-Methods') ?? '', /POST/);
    assert.match(answer.headers.get('Access-Control-Allow-Headers') ?? '', /Git-Protocol/);
  }
  assert.equal(reached.length, 0);
});

test('another repository, a push, or anything else is refused and never reaches GitHub', async () => {
  const { reached, ask } = relayTo();
  for (const path of [
    '/etalii-adp/etalii.adp.git/info/refs?service=git-upload-pack',
    '/etalii-adp/etalii.adp.ide.plicea.git/info/refs?service=git-receive-pack',
    '/etalii-adp/etalii.adp.ide.plicea.git/git-receive-pack',
    '/etalii-adp/etalii.adp.ide.plicea.git/info/refs',
    '/etalii-adp/etalii.adp.ide.plicea.git/HEAD',
    '/etalii-adp/etalii.adp.ide.plicea/info/refs?service=git-upload-pack',
    `${REPOSITORY}/../etalii.adp.git/info/refs?service=git-upload-pack`,
    '/',
  ]) {
    const answer = await ask(path, {
      method: path.endsWith('pack') ? 'POST' : 'GET',
      ...(path.endsWith('pack') ? { body: 'x' } : {}),
    });
    assert.equal(answer.status, 404, path);
    assert.equal(await answer.text(), 'This relay reads etalii-adp/etalii.adp.ide.plicea only.');
  }
  assert.equal(reached.length, 0);
});

test('another method is refused', async () => {
  const { reached, ask } = relayTo();
  assert.equal((await ask(REFS, { method: 'PUT', body: 'x' })).status, 405);
  assert.equal((await ask(PACK, { method: 'DELETE' })).status, 405);
  assert.equal((await ask(REFS, { method: 'POST', body: 'x' })).status, 405);
  assert.equal((await ask(PACK, { method: 'GET' })).status, 405);
  assert.equal(reached.length, 0);
});

test("a page that is not one of Plicea's own, or none, is refused", async () => {
  const { reached, ask } = relayTo();
  for (const origin of ['https://evil.example', 'https://plicea.net.evil.example', 'http://plicea.net', null]) {
    const answer = await ask(REFS, { origin });
    assert.equal(answer.status, 403, String(origin));
    assert.equal(await answer.text(), "This relay answers Plicea's own pages only.");
    assert.equal(answer.headers.get('Access-Control-Allow-Origin'), null);
  }
  assert.equal(reached.length, 0);
});

test('the list of origins takes every port of a host given with :*, and nothing more', () => {
  const list = 'https://plicea.net,http://localhost:*,http://127.0.0.1:*';
  assert.ok(answers('https://plicea.net', list));
  assert.ok(answers('http://localhost:4850', list));
  assert.ok(answers('http://127.0.0.1:8080', list));
  assert.ok(!answers('http://localhost', list));
  assert.ok(!answers('http://localhost.evil.example:80', list));
  assert.ok(!answers('http://127.0.0.1x:80', list));
  assert.ok(!answers('https://plicea.net:443', list));
  assert.ok(!answers(null, list));
});

test('a body over 1 MB is refused', async () => {
  const { reached, ask } = relayTo();
  const answer = await ask(PACK, { method: 'POST', body: new Uint8Array(MOST_BODY + 1) });
  assert.equal(answer.status, 413);
  assert.equal((await ask(PACK, { method: 'POST', body: new Uint8Array(MOST_BODY) })).status, 200);
  assert.equal(reached.length, 1);
});

test('a caller over the limit is told to wait a minute, keyed by its address', async () => {
  const keys: string[] = [];
  const { reached, ask } = relayTo(undefined, {
    caller: '203.0.113.7',
    limit: key => {
      keys.push(key);
      return Promise.resolve(false);
    },
  });
  const answer = await ask(REFS);
  assert.equal(answer.status, 429);
  assert.equal(answer.headers.get('Retry-After'), '60');
  assert.equal(answer.headers.get('Access-Control-Allow-Origin'), ORIGIN);
  assert.equal(
    await answer.text(),
    "Too many requests to Plicea's repository from this address. Try again in a minute.",
  );
  assert.deepEqual(keys, ['203.0.113.7']);
  assert.equal(reached.length, 0);
});

test('GitHub down or failing is told as such', async () => {
  for (const upstream of [
    () => {
      throw new TypeError('fetch failed');
    },
    () => new Response('oops', { status: 503 }),
  ]) {
    const { ask } = relayTo(upstream);
    const answer = await ask(REFS);
    assert.equal(answer.status, 502);
    assert.equal(answer.headers.get('Access-Control-Allow-Origin'), ORIGIN);
    assert.equal(await answer.text(), 'GitHub could not be reached. Try again later.');
  }
});

test('no credential or cookie crosses the relay, in either direction', async () => {
  const { reached, ask } = relayTo(
    () =>
      new Response('refs', {
        status: 200,
        headers: {
          'Content-Type': 'application/x-git-upload-pack-advertisement',
          'Set-Cookie': 'session=secret',
          'WWW-Authenticate': 'Basic realm="GitHub"',
          'X-GitHub-Request-Id': 'A:B:C',
        },
      }),
  );
  const answer = await ask(REFS, {
    headers: { Authorization: 'Basic dXNlcjpwYXNz', Cookie: 'session=mine', 'User-Agent': 'git/isomorphic-git@1.45.3' },
  });
  const sent = nth(reached, 0).headers;
  assert.equal(sent.get('Authorization'), null);
  assert.equal(sent.get('Cookie'), null);
  assert.equal(sent.get('Origin'), null);
  assert.equal(sent.get('User-Agent'), 'plicea-git-relay');
  assert.deepEqual([...sent.keys()].sort(), ['user-agent']);
  assert.equal(answer.headers.get('Set-Cookie'), null);
  assert.equal(answer.headers.get('WWW-Authenticate'), null);
  assert.deepEqual([...answer.headers.keys()].sort(), ['access-control-allow-origin', 'content-type', 'vary']);
});

/* The second passage (spec 106, contracts/relay-push.md; FR-023, FR-024): a visitor's own repository on a listed
   hosting service, fetched and pushed with the visitor's own Authorization. */
const OWN = '/github.com/dana/shop.git';

test("a visitor's fetch and push of their own repository on a listed host are passed on there, with their Authorization", async () => {
  const { reached, ask } = relayTo(
    () =>
      new Response('refs', {
        status: 200,
        headers: { 'Content-Type': 'application/x-git-receive-pack-advertisement', 'X-Other': 'no' },
      }),
  );
  const answer = await ask(`${OWN}/info/refs?service=git-receive-pack`, {
    headers: { Authorization: 'Basic eC1hY2Nlc3MtdG9rZW46dG9rZW4=', 'Git-Protocol': 'version=2', Cookie: 'a=b' },
  });
  assert.equal(answer.status, 200);
  assert.equal(nth(reached, 0).url, 'https://github.com/dana/shop.git/info/refs?service=git-receive-pack');
  assert.equal(nth(reached, 0).headers.get('Authorization'), 'Basic eC1hY2Nlc3MtdG9rZW46dG9rZW4=');
  /* only the named headers pass on, and only the named ones come back */
  assert.deepEqual([...nth(reached, 0).headers.keys()].sort(), ['authorization', 'git-protocol', 'user-agent']);
  assert.equal(answer.headers.get('X-Other'), null);

  const body = new Uint8Array(2 * MOST_BODY);
  const pushed = await ask(`${OWN}/git-receive-pack`, {
    method: 'POST',
    body,
    headers: { 'Content-Type': 'application/x-git-receive-pack-request', Authorization: 'Basic x' },
  });
  assert.equal(pushed.status, 200, 'a push may be larger than a fetch asks');
  assert.equal(nth(reached, 1).url, 'https://github.com/dana/shop.git/git-receive-pack');
  assert.equal(nth(reached, 1).body?.byteLength, body.byteLength);

  /* Azure DevOps, whose addresses have no .git */
  await ask('/dev.azure.com/contoso/Harbour/_git/tides/info/refs?service=git-upload-pack');
  assert.equal(
    nth(reached, 2).url,
    'https://dev.azure.com/contoso/Harbour/_git/tides/info/refs?service=git-upload-pack',
  );
});

test('a refusal of the service comes back as the service said it, with its question for a credential', async () => {
  const { ask } = relayTo(
    () =>
      new Response('Authentication failed', {
        status: 401,
        headers: { 'Content-Type': 'text/plain', 'WWW-Authenticate': 'Basic realm="GitHub"', 'Set-Cookie': 's=1' },
      }),
  );
  const answer = await ask(`${OWN}/info/refs?service=git-receive-pack`);
  assert.equal(answer.status, 401);
  assert.equal(answer.headers.get('WWW-Authenticate'), 'Basic realm="GitHub"');
  assert.equal(answer.headers.get('Access-Control-Expose-Headers'), 'WWW-Authenticate');
  assert.equal(answer.headers.get('Set-Cookie'), null);
  assert.equal(await answer.text(), 'Authentication failed');
});

test("an unlisted host, Plicea's own repository, a page that is not Plicea's, and a push too large are refused there", async () => {
  const { reached, ask } = relayTo();
  for (const path of [
    '/example.org/dana/shop.git/info/refs?service=git-receive-pack',
    '/localhost:8080/dana/shop.git/git-receive-pack',
    '/169.254.169.254/latest/meta.git/info/refs?service=git-upload-pack',
  ]) {
    const answer = await ask(path, {
      method: path.endsWith('pack') ? 'POST' : 'GET',
      ...(path.endsWith('pack') ? { body: 'x' } : {}),
    });
    assert.equal(answer.status, 404, path);
  }
  for (const path of [
    `/github.com${REPOSITORY}/info/refs?service=git-receive-pack`,
    '/github.com/Etalii-ADP/etalii.adp.ide.plicea.git/info/refs?service=git-upload-pack',
  ]) {
    const answer = await ask(path);
    assert.equal(answer.status, 403, path);
    assert.equal(await answer.text(), "Plicea's own repository is read-only here.");
  }
  assert.equal((await ask(`${OWN}/info/refs?service=git-upload-pack`, { origin: 'https://evil.example' })).status, 403);
  for (const path of [
    `${OWN}/info/refs?service=git-upload-pack&x=1`,
    `${OWN}/info/refs`,
    `${OWN}/HEAD`,
    '/github.com/shop.git/git-receive-pack',
  ]) {
    assert.equal((await ask(path)).status, 404, path);
  }
  const { ask: small } = relayTo(undefined, { mostPush: 10 });
  assert.equal((await small(`${OWN}/git-receive-pack`, { method: 'POST', body: new Uint8Array(11) })).status, 413);
  assert.equal(reached.length, 0);
});

test('the second passage logs nothing of a request or its answer', async () => {
  const logged: unknown[] = [];
  const kept = { log: console.log, info: console.info, warn: console.warn, error: console.error, debug: console.debug };
  for (const name of namesIn(kept)) {
    console[name] = (...args: unknown[]) => void logged.push(args);
  }
  try {
    const { ask } = relayTo();
    await ask(`${OWN}/info/refs?service=git-receive-pack`, { headers: { Authorization: 'Basic secret' } });
    await ask(`${OWN}/git-receive-pack`, { method: 'POST', body: 'pack', headers: { Authorization: 'Basic secret' } });
    await ask('/example.org/dana/shop.git/info/refs?service=git-receive-pack');
  } finally {
    Object.assign(console, kept);
  }
  assert.deepEqual(logged, []);
});

test("a browser's preflight of the second passage allows Authorization", async () => {
  const { reached, ask } = relayTo();
  const answer = await ask(`${OWN}/git-receive-pack`, { method: 'OPTIONS' });
  assert.equal(answer.status, 204);
  assert.match(answer.headers.get('Access-Control-Allow-Headers') ?? '', /Authorization/);
  assert.equal(reached.length, 0);
});
