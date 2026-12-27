/* The signalling relay of the tests of a collaboration (spec 102, T019): Trystero's WebSocket relay on the loopback,
   so that the pages of a test meet there and not on the public relays. The address names it to a page as
   ?collaborate-relay=<url>. */
import { createServer } from 'node:net';
import { createWsRelayServer } from '@trystero-p2p/ws-relay/server';

/* a port of the loopback nobody uses */
const freePort = () =>
  new Promise((done, failed) => {
    const probe = createServer();
    probe.once('error', failed);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => {
        done(port);
      });
    });
  });

/* Starts a relay for collaboration on a free port. */
export async function startRelay() {
  const port = await freePort();
  const server = createWsRelayServer({ host: '127.0.0.1', port });
  await server.ready;
  return { url: `ws://127.0.0.1:${port}`, close: () => server.close() };
}
