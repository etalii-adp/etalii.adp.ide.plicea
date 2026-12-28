/* The WebSocket Client against a server on this computer: a request that is sent once, and a connection a person talks
   over. */
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { WebSocketServer } from 'ws';
import type { ToolCall } from '../../../../../core/platform/service/tool-call';
import type { ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import { closeTalks, type Talk } from '../../../../libraries/library-network-client/0.0.1/public';
import { findingsOf } from '../../../../libraries/library-network-client/0.0.1/format/findings';
import { textIn } from '../../../../libraries/library-network-client/0.0.1/format/rules';
import { clientHost, made, one } from '../../../../libraries/library-network-client/0.0.1/tests/client-host';
import { newExampleFile } from '../disk/starter';
import { protocol } from '../format/protocol';
import { calls } from '../service/calls/calls';
import { nth } from '../../../../../core/platform/present';

let server: WebSocketServer;
let url = '';
before(async () => {
  server = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  server.on('connection', (socket, request) => {
    if (request.url === '/greets') {
      socket.send(`hello ${request.headers['x-who'] as string}`);
    }
    socket.on('message', (data, isBinary) => {
      socket.send(data as Buffer, { binary: isBinary });
    });
  });
  await new Promise(done => server.once('listening', done));
  url = `ws://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => {
  closeTalks();
  server.clients.forEach(socket => {
    socket.terminate();
  });
  server.close();
});

test('it sends its messages and hears the answers', async () => {
  const host = clientHost(() => one({ url, messages: [{ value: 'one' }, { value: 'ff 00', as: 'hex' }], answers: 2 }));
  const answer = await made(calls, 'send', { request: 'r' }, host);
  assert.equal(answer.error, undefined);
  assert.equal(answer.valid, true);
  assert.equal(textIn(nth(answer.received, 0)), 'one');
  assert.equal(nth(answer.received, 1).base64, '/wA=');
});
test('it is opened with its headers', async () => {
  const host = clientHost(() => one({ url: `${url}/greets`, headers: [{ name: 'X-Who', value: 'Plicea' }] }));
  assert.equal(textIn(nth((await made(calls, 'send', { request: 'r' }, host)).received, 0)), 'hello Plicea');
});
test('fewer messages than it waits for are not valid', async () => {
  const host = clientHost(() => one({ url, timeout: 1 }));
  const answer = await made(calls, 'send', { request: 'r' }, host);
  assert.equal(answer.valid, false);
});
test('a person talks over a connection that stays open', async () => {
  const host = clientHost(() => one({ url }));
  assert.equal((await made<Talk>(calls, 'open', { request: 'r' }, host)).open, true);
  await made(calls, 'say', { request: 'r', message: 'hi' }, host);
  let talk = await made<Talk>(calls, 'heard', { request: 'r', from: 0 }, host);
  for (let tries = 0; talk.count < 3 && tries < 100; tries++) {
    await new Promise(done => setTimeout(done, 10));
    talk = await made<Talk>(calls, 'heard', { request: 'r', from: 0 }, host);
  }
  assert.deepEqual(
    talk.lines.map(line => line.way),
    ['note', 'sent', 'heard'],
  );
  assert.equal((await made<Talk>(calls, 'hang_up', { request: 'r' }, host)).open, false);
  await assert.rejects(async () => made(calls, 'say', { request: 'r', message: 'x' }, host), /closed/);
});
/* what the agent is told of a call it makes */
async function told(name: string, args: Record<string, unknown>, host: ToolServiceHost): Promise<string> {
  const call = calls[name] as ToolCall<Record<string, unknown>>;
  const answer = await call.run(args, host);
  return (await call.agent?.saidWith?.(answer, args, host)) ?? '';
}
test('the agent talks over a connection, by the name of the request, and is told no secret', async () => {
  const doc = one(
    { url: `${url}/greets`, headers: [{ name: 'X-Who', value: '{{key}}' }] },
    { variables: [{ id: 'k', name: 'key', value: '', secret: true }] },
  );
  const host = clientHost(() => doc);
  await made(calls, 'set_secret', { variable: 'k', value: 'open sesame' }, host);
  const request = 'A request';
  const greeted = await told('open', { request }, host);
  assert.match(greeted, /open\.\n\[1\] received after .*: hello •••\nRead on from line 2\./);
  const answered = await told('say', { request, message: 'hi' }, host);
  assert.match(answered, /\[3\] received after .*: hi\nRead on from line 4\./);
  assert.match(await told('heard', { request, from: 4 }, host), /Nothing new/);
  assert.match(await told('heard', { request }, host), /\[0\] note .*Connected/);
  await told('hang_up', { request }, host);
  assert.match(await told('heard', { request, from: 4, wait: 5 }, host), /closed\.\n\[4\] note .*Disconnected/);
  await assert.rejects(async () => told('say', { request, message: 'x' }, host), /Connect again/);
});
test('the agent reads the last answers, and is told where a request was not sent or is not there', async () => {
  const host = { ...clientHost(() => one({ url, messages: [{ value: 'one' }] })), item: 'another' };
  assert.match(await told('lasts', {}, host), /No request was sent/);
  assert.match(await told('last', { request: 'A request' }, host), /"A request" was not sent/);
  await assert.rejects(async () => told('last', { request: 'No such' }, host), /The requests are: "A request"/);
  await made(calls, 'send', { request: 'r' }, host);
  assert.match(await told('last', { request: 'A request' }, host), /^Valid\.[^]*Received:\none$/);
  assert.equal(await told('lasts', {}, host), '- A request (id r): valid, answered');
});
test('a new one can be sent as it is', () => {
  assert.deepEqual(findingsOf(protocol, newExampleFile()), []);
});
