/* The stand-in of GitHub behind the relay's own code (etalii.adp spec 105, T007): every test that reaches git over
   HTTP goes through src/collaboration-relay/handler.ts, run in Node, as a page reaches GitHub through the deployed Worker. */
import './tools-given';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { relay, type Settings } from '../../src/collaboration-relay/handler';
import { REPOSITORY_PATH, startGitStandIn, type GitStandIn } from '../support/git-stand-in.mjs';

export const ORIGIN = 'http://localhost:4850';

export interface Relayed {
  /** the address of the repository through the relay, as a page names it */
  url: string;
  standIn: GitStandIn;
  close: () => Promise<void>;
}

async function requestOf(message: IncomingMessage): Promise<Request> {
  const chunks: Buffer[] = [];
  for await (const chunk of message) {
    chunks.push(chunk as Buffer);
  }
  const headers = new Headers();
  for (const [name, value] of Object.entries(message.headers)) {
    if (value !== undefined) {
      headers.set(name, Array.isArray(value) ? value.join(', ') : value);
    }
  }
  const bodied = message.method !== 'GET' && message.method !== 'HEAD' && message.method !== 'OPTIONS';
  return new Request(`http://${message.headers.host}${message.url}`, {
    method: message.method ?? 'GET',
    headers,
    ...(bodied ? { body: Buffer.concat(chunks) } : {}),
  });
}

/** serves the repository at `from` through the relay; `settings` replaces any of the relay's settings */
export async function relayed(from: string, settings: Partial<Settings> = {}): Promise<Relayed> {
  const standIn = await startGitStandIn(from);
  const answered = async (message: IncomingMessage, response: ServerResponse): Promise<void> => {
    const answer = await relay(await requestOf(message), {
      upstream: standIn.url,
      allowedOrigins: 'http://localhost:*,http://127.0.0.1:*',
      caller: message.socket.remoteAddress,
      ...settings,
    });
    response.writeHead(answer.status, Object.fromEntries(answer.headers));
    response.end(Buffer.from(await answer.arrayBuffer()));
  };
  const server = createServer((message, response) => void answered(message, response));
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}${REPOSITORY_PATH}`,
    standIn,
    close: async () => {
      server.closeAllConnections();
      await new Promise(done => server.close(done));
      await standIn.close();
    },
  };
}

/** The relay's second passage in front of a stand-in of a hosting service (spec 106): `host` is passed on to it. */
export async function relayedHost(
  standInUrl: string,
  host = 'github.com',
): Promise<{ relay: string; close: () => Promise<void> }> {
  const answered = async (message: IncomingMessage, response: ServerResponse): Promise<void> => {
    const answer = await relay(await requestOf(message), {
      upstream: 'http://127.0.0.1:1',
      allowedOrigins: 'http://localhost:*,http://127.0.0.1:*',
      hosts: host,
      upstreamOf: () => standInUrl,
    });
    response.writeHead(answer.status, Object.fromEntries(answer.headers));
    response.end(Buffer.from(await answer.arrayBuffer()));
  };
  const server = createServer((message, response) => void answered(message, response));
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  const { port } = server.address() as AddressInfo;
  return {
    relay: `http://127.0.0.1:${port}`,
    close: async () => {
      server.closeAllConnections();
      await new Promise(done => server.close(done));
    },
  };
}
