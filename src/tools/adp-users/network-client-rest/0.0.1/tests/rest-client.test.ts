/* The REST API Client against a server on this computer: what it sends, what it says came back, and when that is valid. */
import assert from 'node:assert/strict';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { clientHost, made, one } from '../../../../libraries/library-network-client/0.0.1/tests/client-host';
import { textIn } from '../../../../libraries/library-network-client/0.0.1/format/rules';
import type { Answer } from '../../../../libraries/library-network-client/0.0.1/public';
import { newExampleFile } from '../disk/starter';
import { protocol } from '../format/protocol';
import { findingsOf } from '../../../../libraries/library-network-client/0.0.1/format/findings';
import { calls } from '../service/calls/calls';
import { addressOf } from '../service/calls/exchange';
import { nth, present } from '../../../../../core/platform/present';

let server: Server;
let base = '';
const bodyIn = async (request: IncomingMessage): Promise<string> => {
  const parts: Buffer[] = [];
  for await (const part of request) {
    parts.push(part as Buffer);
  }
  return Buffer.concat(parts).toString();
};
before(async () => {
  server = createServer((request, response) => {
    void (async () => {
      const body = await bodyIn(request);
      if (request.url === '/moved') {
        response.writeHead(302, { location: '/there', 'set-cookie': ['a=1; Path=/; HttpOnly', 'b=2'] }).end();
      } else if (request.url === '/zipped') {
        response.writeHead(200, { 'content-type': 'application/json', 'content-encoding': 'gzip' });
        response.end(gzipSync('{"zipped":true}'));
      } else if (request.url === '/slow') {
        setTimeout(() => response.end('late'), 3000).unref();
      } else if (request.url === '/broken') {
        response.writeHead(500, { 'content-type': 'text/plain' }).end('it broke');
      } else {
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ method: request.method, url: request.url, headers: request.headers, body }));
      }
    })();
  });
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => {
  server.closeAllConnections();
  server.close();
});

interface Echo {
  readonly method: string;
  readonly url: string;
  readonly headers: Record<string, string>;
  readonly body: string;
}
const sent = (request: Record<string, unknown>, more = {}): Promise<Answer> =>
  made(
    calls,
    'send',
    { request: 'r' },
    clientHost(() => one({ url: base, ...request }, more)),
  );
const echoed = async (request: Record<string, unknown>): Promise<Echo> => {
  const answer = await sent(request);
  assert.equal(answer.error, undefined);
  return JSON.parse(textIn(nth(answer.received, 0)) ?? '') as Echo;
};

test('it sends the parameters, headers, cookies and body of a request', async () => {
  const got = await echoed({
    method: 'POST',
    url: `${base}/things?a=1`,
    params: [
      { name: 'q', value: 'a b&c' },
      { name: 'off', value: 'x', off: true },
    ],
    headers: [{ name: 'X-One', value: '1' }],
    cookies: [
      { name: 'a', value: '1' },
      { name: 'b', value: '2' },
    ],
    send: 'json',
    body: '{"name":"thing"}',
  });
  assert.equal(got.method, 'POST');
  assert.equal(got.url, '/things?a=1&q=a%20b%26c');
  assert.equal(got.headers['x-one'], '1');
  assert.equal(got.headers.cookie, 'a=1; b=2');
  assert.equal(got.headers['content-type'], 'application/json');
  assert.equal(got.headers['user-agent'], 'Plicea');
  assert.equal(got.body, '{"name":"thing"}');
});
test('it sends a form and a multipart form', async () => {
  const form = [
    { name: 'a', value: '1 2' },
    { name: 'b', value: 'é' },
  ];
  assert.equal((await echoed({ method: 'POST', send: 'form', form })).body, 'a=1+2&b=%C3%A9');
  const parts = await echoed({ method: 'POST', send: 'multipart', form });
  const mark = present(parts.headers['content-type'], "parts.headers['content-type']").split('boundary=')[1];
  assert.equal(parts.body.split(`--${mark}`).length, 4);
  assert.match(parts.body, /name="b"\r\n\r\né\r\n/);
});
test('it says who asks in each way', async () => {
  assert.equal(
    (await echoed({ auth: 'basic', user: 'me', password: 'p' })).headers.authorization,
    `Basic ${Buffer.from('me:p').toString('base64')}`,
  );
  assert.equal((await echoed({ auth: 'bearer', token: 't' })).headers.authorization, 'Bearer t');
  assert.equal((await echoed({ auth: 'key', token: 't' })).headers['x-api-key'], 't');
  assert.equal((await echoed({ auth: 'key', token: 't', keyname: 'k', keyin: 'param' })).url, '/?k=t');
});
test('it follows a redirect, or says that there is one', async () => {
  const followed = await sent({ url: `${base}/moved` });
  assert.equal(followed.status, '200');
  assert.equal(followed.address, `${base}/there`);
  const stayed = await sent({ url: `${base}/moved`, follow: false });
  assert.equal(stayed.status, '302');
  assert.deepEqual(stayed.cookies, [
    { name: 'a', value: '1', holds: 'Path=/; HttpOnly' },
    { name: 'b', value: '2', holds: '' },
  ]);
});
test('it unpacks an answer', async () => {
  assert.equal(textIn(nth((await sent({ url: `${base}/zipped` })).received, 0)), '{"zipped":true}');
});
test('an answer is valid by the checks of its request, or by its status', async () => {
  assert.equal((await sent({})).valid, true);
  assert.equal((await sent({ url: `${base}/broken` })).valid, false);
  const expected = await sent({
    url: `${base}/broken`,
    checks: [
      { id: 'a', of: 'status', is: 'equals', value: '500' },
      { id: 'b', of: 'text', is: 'contains', value: 'broke' },
    ],
  });
  assert.equal(expected.valid, true);
});
test('what fails is an answer that says why', async () => {
  const late = await sent({ url: `${base}/slow`, timeout: 1 });
  assert.equal(late.valid, false);
  assert.match(late.error ?? '', /1 s/);
  assert.match((await sent({ url: 'http://127.0.0.1:1' })).error ?? '', /127\.0\.0\.1/);
  assert.match((await sent({ url: 'ftp://example.org' })).error ?? '', /ftp/);
});
test('a secret is sent and never told', async () => {
  const host = clientHost(() =>
    one(
      { url: base, auth: 'bearer', token: '{{key}}', params: [{ name: 'k', value: '{{key}}' }] },
      { variables: [{ id: 'v', name: 'key', secret: true }] },
    ),
  );
  assert.match((await made(calls, 'send', { request: 'r' }, host)).error ?? '', /key/);
  await made(calls, 'set_secret', { variable: 'v', value: 'hush-hush' }, host);
  const answer = await made(calls, 'send', { request: 'r' }, host);
  const got = JSON.parse(textIn(nth(answer.received, 0)) ?? '') as Echo;
  assert.equal(got.headers.authorization, 'Bearer hush-hush');
  assert.ok(!JSON.stringify(answer.log.filter(line => line.way !== 'heard')).includes('hush'));
  assert.ok(!answer.address.includes('hush'));
  assert.deepEqual(host.pushed, ['answered', 'answered']);
});
test('parameters are added to an address where it has some, and before its mark', () => {
  const a = [{ name: 'a', value: '1' }];
  assert.equal(addressOf('https://x/y', a), 'https://x/y?a=1');
  assert.equal(addressOf('https://x/y?b=2#c', a), 'https://x/y?b=2&a=1#c');
  assert.equal(addressOf('https://x/y?', []), 'https://x/y?');
});
test('a new one can be sent as it is', () => {
  assert.deepEqual(findingsOf(protocol, newExampleFile()), []);
});
