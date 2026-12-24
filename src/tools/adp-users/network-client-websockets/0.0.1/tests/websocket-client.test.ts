/* The WebSocket Client against a server on this computer: a request that is sent once, and a connection a person talks
   over. */
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { WebSocketServer } from 'ws';
import type { Talk } from '../../../../libraries/library-network-client/0.0.1/public';
import { findingsOf } from '../../../../libraries/library-network-client/0.0.1/model/findings';
import { textIn } from '../../../../libraries/library-network-client/0.0.1/model/rules';
import { closeTalks } from '../../../../libraries/library-network-client/0.0.1/backend/public';
import { clientHost, made, one } from '../../../../libraries/library-network-client/0.0.1/tests/client-host';
import { newExampleFile } from '../disk/starter';
import { protocol } from '../model/protocol';
import { calls } from '../backend/calls/calls';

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
  assert.equal(textIn(answer.received[0]), 'one');
  assert.equal(answer.received[1].base64, '/wA=');
});
test('it is opened with its headers', async () => {
  const host = clientHost(() => one({ url: `${url}/greets`, headers: [{ name: 'X-Who', value: 'Plicea' }] }));
  assert.equal(textIn((await made(calls, 'send', { request: 'r' }, host)).received[0]), 'hello Plicea');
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
test('a new one can be sent as it is', () => {
  assert.deepEqual(findingsOf(protocol, newExampleFile()), []);
});
