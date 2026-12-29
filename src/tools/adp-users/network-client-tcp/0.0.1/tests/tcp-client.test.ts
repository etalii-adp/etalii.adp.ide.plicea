/* The TCP client against a server on this computer that answers each line it is sent. */
import assert from 'node:assert/strict';
import { createServer, type AddressInfo, type Server } from 'node:net';
import { after, before, test } from 'node:test';
import { findingsOf } from '../../../../libraries/library-network-client/0.0.1/format/findings';
import { textIn } from '../../../../libraries/library-network-client/0.0.1/format/rules';
import type { Answer } from '../../../../libraries/library-network-client/0.0.1/public';
import { clientHost, made, one } from '../../../../libraries/library-network-client/0.0.1/tests/client-host';
import { newExampleFile } from '../disk/starter';
import { protocol } from '../format/protocol';
import { calls } from '../service/calls/calls';
import { nth } from '../../../../../core/platform/present';

let server: Server;
let port = 0;
before(async () => {
  server = createServer(socket => {
    let said = '';
    socket.on('error', () => undefined);
    socket.on('data', data => {
      said += data.toString('latin1');
      if (said === 'bye\r\n') {
        socket.end('farewell');
      } else {
        /* in two pieces, as a network brings them */
        const back = JSON.stringify(said);
        socket.write(back.slice(0, 2));
        setTimeout(() => socket.write(back.slice(2)), 30);
        said = '';
      }
    });
  });
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  ({ port } = server.address() as AddressInfo);
});
after(() => server.close());

const sent = (request: Record<string, unknown>): Promise<Answer> =>
  made(
    calls,
    'send',
    { request: 'r' },
    clientHost(() => one({ host: '127.0.0.1', port, quiet: 200, ...request })),
  );

test('it sends a line, and the pieces that come back are one answer', async () => {
  const answer = await sent({ messages: [{ value: 'hello' }] });
  assert.equal(answer.error, undefined);
  assert.equal(answer.received.length, 1);
  assert.equal(textIn(nth(answer.received, 0)), '"hello\\r\\n"');
  assert.equal(answer.valid, true);
});
test('a text ends as the request says, and bytes are sent as they are', async () => {
  assert.equal(textIn(nth((await sent({ messages: [{ value: 'a' }], ending: 'none' })).received, 0)), '"a"');
  assert.equal(textIn(nth((await sent({ messages: [{ value: 'a\nb' }], ending: 'lf' })).received, 0)), '"a\\nb\\n"');
  assert.equal(textIn(nth((await sent({ messages: [{ value: '61 62', as: 'hex' }] })).received, 0)), '"ab"');
});
test('an answer is complete once the service closes the connection', async () => {
  const answer = await sent({ messages: [{ value: 'bye' }], quiet: 60_000 });
  assert.equal(textIn(nth(answer.received, 0)), 'farewell');
});
test('a port nothing listens at is said', async () => {
  const answer = await sent({ port: 1 });
  assert.equal(answer.valid, false);
  assert.match(answer.error ?? '', /127\.0\.0\.1/);
});
test('a new one can be sent as it is', () => {
  assert.deepEqual(findingsOf(protocol, newExampleFile()), []);
});
