/* The UDP Client against a socket on this computer that sends every datagram back twice. */
import assert from 'node:assert/strict';
import { createSocket, type Socket } from 'node:dgram';
import { after, before, test } from 'node:test';
import { findingsOf } from '../../../../libraries/library-network-client/0.0.1/format/findings';
import { textIn } from '../../../../libraries/library-network-client/0.0.1/format/rules';
import type { Answer } from '../../../../libraries/library-network-client/0.0.1/public';
import { clientHost, made, one } from '../../../../libraries/library-network-client/0.0.1/tests/client-host';
import { newExampleFile } from '../disk/starter';
import { protocol } from '../format/protocol';
import { calls } from '../service/calls/calls';

let server: Socket;
before(async () => {
  server = createSocket('udp4', (data, from) => {
    if (data.toString() !== 'silence') {
      server.send(data, from.port, from.address);
      server.send(data, from.port, from.address);
    }
  });
  await new Promise<void>(done => server.bind(0, '127.0.0.1', done));
});
after(() => server.close());

const sent = (request: Record<string, unknown>): Promise<Answer> =>
  made(
    calls,
    'send',
    { request: 'r' },
    clientHost(() => one({ host: '127.0.0.1', port: server.address().port, timeout: 1, ...request })),
  );

test('it sends a datagram and hears as many as it waits for', async () => {
  const first = await sent({ messages: [{ value: 'hi' }] });
  assert.equal(first.error, undefined);
  assert.deepEqual(first.received.map(textIn), ['hi']);
  const both = await sent({
    messages: [{ value: '00 ff', as: 'hex' }],
    answers: 2,
    checks: [{ id: 'c', of: 'hex', is: 'contains', value: '00 ff' }],
  });
  assert.equal(both.received.length, 2);
  assert.equal(both.valid, true);
});
test('none that come are not valid, unless it waits for none', async () => {
  assert.equal((await sent({ messages: [{ value: 'silence' }] })).valid, false);
  assert.equal((await sent({ messages: [{ value: 'silence' }], answers: 0 })).valid, true);
});
test('a new one can be sent as it is', () => {
  assert.deepEqual(findingsOf(protocol, newExampleFile()), []);
});
