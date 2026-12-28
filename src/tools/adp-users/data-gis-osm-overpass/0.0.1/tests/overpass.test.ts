/* OSM Overpass's query (service/agent/query.ts): the endpoints are asked in the order the settings list them until one
   answers, a wrong query is told at once, an error comes only where none answers, and nothing it says holds a token or
   an endpoint's parameters. Every endpoint here is a function that answers as an Overpass instance would: no test
   reaches the network. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ToolFunctionHost } from '../../../../../core/platform/service/functions';
import { askOverpass, QueryRefused, runtimeErrorIn } from '../service/agent/query';
import { functions } from '../service/agent/functions';
import { addressOf, DEFAULT_ENDPOINTS, endpointsIn, tokenKey } from '../endpoints';
import { io } from '../tool';
import { networkOf } from '../../../../ide/ide-io/0.0.1/service/processes-of';
import { hostsNamedIn } from '../../../../../core/service/workspace/tools/tool-io';
import { wrongArgs } from '../../../../../core/service/workspace/agent/tools';
import { present } from '../../../../../core/platform/present';

interface Asked {
  readonly address: string;
  readonly init: RequestInit;
}
/* a host whose endpoints answer as answers says, by host, and that keeps what it was asked */
function hostWith(
  answers: Readonly<Record<string, (asked: Asked) => Response | Promise<Response>>>,
  settings: Readonly<Record<string, string>> = {},
  secrets: Readonly<Record<string, string>> = {},
): ToolFunctionHost & { readonly asked: Asked[] } {
  const asked: Asked[] = [];
  return {
    asked,
    setting: key => Promise.resolve(settings[key]),
    secret: key => Promise.resolve(secrets[key]),
    offered: { ownComputer: true, online: false, processes: true, network: true },
    ask: async (address, init = {}) => {
      asked.push({ address, init });
      const answer = answers[new URL(address).hostname];
      if (!answer) {
        throw new TypeError('fetch failed');
      }
      return answer({ address, init });
    },
  };
}
const list = (...entries: object[]): string => JSON.stringify(entries);
const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const QUERY = '[out:json];node(1);out;';

test('the first endpoint that answers is the one whose answer is told, after those that did not', async () => {
  const host = hostWith({
    'overpass-api.de': () => new Response('Too many requests', { status: 429 }),
    'overpass.private.coffee': () => new Response('<html><body>Gateway Timeout</body></html>', { status: 504 }),
    'maps.mail.ru': () => json({ elements: [{ type: 'node', id: 1 }] }),
    'overpass.openstreetmap.ru': () => assert.fail('asked after one answered'),
  });
  const answered = await askOverpass({ query: QUERY }, host);
  assert.equal(answered.by, 'https://maps.mail.ru/osm/tools/overpass/api/interpreter');
  assert.match(answered.said, /"id":1/);
  assert.match(answered.said, /overpass-api\.de\/api\/interpreter: HTTP 429 \(too many requests\)/);
  assert.match(answered.said, /HTTP 504: Gateway Timeout/);
  assert.deepEqual(
    host.asked.map(one => new URL(one.address).hostname),
    ['overpass-api.de', 'overpass.private.coffee', 'maps.mail.ru'],
  );
});

test('the query is posted as data, with the User-Agent of the settings, or the one it comes with', async () => {
  const host = hostWith(
    { 'overpass-api.de': () => json({ elements: [] }) },
    { userAgent: 'Atlas survey (ops@example.org)' },
  );
  await askOverpass({ query: QUERY }, host);
  const { init } = present(host.asked[0], 'host.asked[0]');
  assert.equal(init.method, 'POST');
  assert.equal(new URLSearchParams(init.body as string).get('data'), QUERY);
  assert.equal((init.headers as Record<string, string>)['User-Agent'], 'Atlas survey (ops@example.org)');
  const plain = hostWith({ 'overpass-api.de': () => json({ elements: [] }) });
  await askOverpass({ query: QUERY }, plain);
  assert.match(
    present(
      (present(plain.asked[0], 'plain.asked[0]').init.headers as Record<string, string>)['User-Agent'],
      "(present(plain.asked[0], 'plain.asked[0]').init.headers a...",
    ),
    /^Plicea-OSM-Overpass\//,
  );
});

test('an endpoint is asked with its parameters and its token, and neither is ever told', async () => {
  const endpoints = list(
    { id: 'down', url: 'https://down.example.org/api/interpreter', parameters: 'key=SECRETPARAM' },
    { id: 'own', url: 'https://overpass.example.org/api/interpreter', parameters: 'key=k1&lang=nl' },
  );
  const host = hostWith(
    {
      'down.example.org': () => {
        throw new TypeError('connect ECONNREFUSED with Bearer TOKEN-ONE');
      },
      'overpass.example.org': () => json({ elements: [] }),
    },
    { endpoints },
    { [tokenKey('down')]: 'TOKEN-ONE', [tokenKey('own')]: 'TOKEN-TWO' },
  );
  const answered = await askOverpass({ query: QUERY }, host);
  const second = present(host.asked[1], 'host.asked[1]');
  assert.equal(new URL(second.address).searchParams.get('key'), 'k1');
  assert.equal(new URL(second.address).searchParams.get('lang'), 'nl');
  assert.equal((second.init.headers as Record<string, string>).Authorization, 'Bearer TOKEN-TWO');
  assert.doesNotMatch(answered.said, /TOKEN-ONE|TOKEN-TWO|SECRETPARAM|k1/);
  assert.match(answered.said, /https:\/\/down\.example\.org\/api\/interpreter: connect ECONNREFUSED/);
});

test('an answer that says the query ran out of time on an endpoint is passed over for the next', async () => {
  const host = hostWith({
    'overpass-api.de': () =>
      json({ elements: [], remark: 'runtime error: Query timed out in "query" at line 1 after 26 seconds.' }),
    'overpass.private.coffee': () => json({ elements: [{ type: 'way', id: 7 }] }),
  });
  const answered = await askOverpass({ query: QUERY }, host);
  assert.equal(answered.by, 'https://overpass.private.coffee/api/interpreter');
  assert.match(answered.said, /runtime error: Query timed out/);
  assert.equal(
    runtimeErrorIn('<osm><remark> runtime error: out of memory </remark></osm>'),
    'runtime error: out of memory',
  );
  assert.equal(runtimeErrorIn('{"elements":[]}'), undefined);
});

test('a query an endpoint refuses as wrong is told at once, as every endpoint would refuse it', async () => {
  const host = hostWith({
    'overpass-api.de': () =>
      new Response('<p><strong>Error</strong>: line 1: parse error: unknown type "nod"</p>', { status: 400 }),
  });
  await assert.rejects(
    askOverpass({ query: 'nod(1);out;' }, host),
    (error: unknown) => error instanceof QueryRefused && error.message.includes('parse error: unknown type "nod"'),
  );
  assert.equal(host.asked.length, 1);
});

test('only where no endpoint answers is the query answered with an error, naming what each said', async () => {
  const host = hostWith({ 'overpass-api.de': () => new Response('', { status: 503 }) });
  await assert.rejects(askOverpass({ query: QUERY }, host), (error: unknown) => {
    const message = (error as Error).message;
    assert.match(message, /^No Overpass endpoint answered the query\./);
    assert.match(message, /1\. https:\/\/overpass-api\.de\/api\/interpreter: HTTP 503/);
    assert.match(message, /4\. https:\/\/overpass\.openstreetmap\.ru\/api\/interpreter: fetch failed/);
    return true;
  });
  assert.equal(host.asked.length, DEFAULT_ENDPOINTS.length);
});

test('an endpoint that keeps it waiting is passed over once the wait is up', async () => {
  const host = hostWith({
    'overpass-api.de': ({ init }) =>
      new Promise<Response>((_, refuse) =>
        init.signal?.addEventListener('abort', () => {
          refuse(present(init.signal, 'init.signal').reason as Error);
        }),
      ),
    'overpass.private.coffee': () => json({ elements: [] }),
  });
  /* the wait's own timer keeps no program alive: this one does, while the test waits */
  const alive = setTimeout(() => undefined, 5000);
  try {
    const answered = await askOverpass({ query: QUERY, waitSeconds: 0.05 }, host);
    assert.equal(answered.by, 'https://overpass.private.coffee/api/interpreter');
    assert.match(answered.said, /overpass-api\.de\/api\/interpreter: it did not answer within/);
  } finally {
    clearTimeout(alive);
  }
});

test('a long answer is cut short, and says how to narrow it', async () => {
  const host = hostWith({ 'overpass-api.de': () => new Response('x'.repeat(5000)) });
  const answered = await askOverpass({ query: QUERY, maxCharacters: 1000 }, host);
  assert.match(answered.said, /the answer is 5000 characters long, and only the first 1000 are shown/);
});

test('without the network, as in the online version, or with no endpoint listed, the agent is told why', async () => {
  const offline = { ...hostWith({}), offered: { ownComputer: false, online: true, processes: false, network: false } };
  await assert.rejects(askOverpass({ query: QUERY }, offline), /reaches no network/);
  await assert.rejects(
    askOverpass({ query: QUERY }, hostWith({}, { endpoints: '[]' })),
    /No Overpass endpoint is listed/,
  );
});

test('the list of the settings is read whole entries alone, an address that is not https left out', () => {
  assert.deepEqual(endpointsIn(undefined), DEFAULT_ENDPOINTS);
  assert.deepEqual(
    endpointsIn(
      list(
        { id: 'a', url: 'http://plain.example.org/api/interpreter' },
        { id: 'b', url: ' https://b.example.org/api/interpreter ', parameters: '' },
        { id: 'c d', url: 'https://c.example.org/api/interpreter' },
        { id: 'e' },
      ),
    ),
    [{ id: 'b', url: 'https://b.example.org/api/interpreter' }],
  );
  assert.deepEqual(endpointsIn('not json'), []);
  assert.equal(
    addressOf({ id: 'x', url: 'https://x.example.org/api/interpreter?a=1', parameters: 'b=2\nc=3' }),
    'https://x.example.org/api/interpreter?a=1&b=2&c=3',
  );
});

test('ide-io lets it ask the hosts it comes with and those its own settings name, and no other', async () => {
  const tool = { named: { label: 'OSM Overpass' }, io };
  const configured = hostsNamedIn([
    JSON.stringify(list({ id: 'own', url: 'https://overpass.example.org/api/interpreter' })),
  ]);
  assert.deepEqual(configured, ['overpass.example.org']);
  const ask = networkOf(tool, configured).ask;
  await assert.rejects(
    ask('https://elsewhere.example.org/api/interpreter'),
    /neither its tool.ts declares nor its settings name/,
  );
  await assert.rejects(
    networkOf({ io: { hosts: [] } }, configured).ask('https://overpass.example.org/'),
    /does not declare/,
  );
  assert.deepEqual(
    [...io.hosts],
    DEFAULT_ENDPOINTS.map(one => new URL(one.url).hostname),
  );
});

test('its function says it is the only way to query Overpass, and takes typed arguments alone', () => {
  const [query] = functions;
  assert.equal(present(query, 'query').name, 'query');
  assert.match(present(query, 'query').description, /only way an agent may query OpenStreetMap Overpass data/);
  assert.match(present(query, 'query').meta.when ?? '', /only way to query the Overpass API/);
  assert.match(wrongArgs(present(query, 'query').parameters, {}) ?? '', /"query" is missing/);
  assert.match(
    wrongArgs(present(query, 'query').parameters, { query: QUERY, waitSeconds: '10' }) ?? '',
    /must be a whole number/,
  );
  assert.equal(
    wrongArgs(present(query, 'query').parameters, { query: QUERY, waitSeconds: 30, maxCharacters: 2000 }),
    undefined,
  );
});
