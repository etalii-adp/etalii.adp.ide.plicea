/* What the program listens with: the pages, and the storage behind one WebSocket (research R15). It listens on the
   computer itself and nowhere else, answers a request only when its Host is its own address, and lets a WebSocket in
   only when its Origin is. So a page of another site, another computer, and a name that was pointed at this computer
   are each refused before anything is read. A deployment (deployment.ts) may name another address to listen on, and
   the names and origins of a proxy in front of it; nothing else is answered then either. */
import { createServer, type IncomingMessage, type Server as HttpServer } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer } from 'ws';
import type { Socket } from '../core/service/backends/wire/socket';
import { ON_THIS_COMPUTER, type Deployment } from '../core/service/workspace/deployment';
import { asked } from '../core/service/calls/activity';
import { PACKAGES } from '../core/loader/packaged';
import { present } from '../core/platform/present';

/* a file of the built pages: what it is, and its bytes; status where it is answered as something other than found, as
   the page of a portal that is not set up yet */
export interface Page {
  type: string;
  body: Uint8Array;
  status?: number;
}
/* What a listener serves (spec 101, research R5): the pages of a portal, and its storage behind a WebSocket at a path
   of its own. One listener serves the user portal and the administration portal, or each has a listener. */
export interface Portal {
  /* the file of a path as this portal answers it, and nothing where it has no such page */
  pages: (path: string) => Page | undefined;
  /* where its storage is, as /storage */
  storage: string;
  attach: (socket: Socket) => void;
}
export interface Listening {
  port: number;
  /* the address a browser opens, ending in / */
  url: string;
  close: () => Promise<void>;
}

/* the one address it listens on, and the names a browser on this computer can give it */
export const ADDRESS = '127.0.0.1';
const NAMES = [ADDRESS, 'localhost'];
/* where the storage is, for a page the program serves: of the user portal, and of the administration portal */
export const STORAGE_PATH = '/storage';
export const ADMIN_STORAGE_PATH = '/admin/storage';
/* what answers that the program runs */
export const HEALTH_PATH = '/health';
export const DEFAULT_PORT = 4850;
/* how many ports after the first are tried where none was asked for */
const TRIED = 50;

/* What a page may load and reach (the second architecture review, recommendation 2): its scripts from the program
   alone, never inline and never evaluated; its styles from the program, inline ones and the fonts it keeps; pictures of
   its own, those it makes itself, and the tiles of a map, which come from the base layer a person chooses, their own
   tiles at any https address among them, so that an image of any https address is allowed (it runs nothing); its
   storage over a WebSocket of its own address, and the signaling relays of a collaboration, which a person sets and
   so are any wss: address. Nothing is embedded or posted elsewhere. A page frames the program's own pages (FRAMED), and
   the website of a website bookmark at any https address, which the bookmark's frame sandboxes: it runs at its own
   origin and reaches nothing of the page's. A script that a page was made to run against these rules is refused by the browser, which
   is what keeps the sign-in a page holds from being read and sent elsewhere. */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  /* WebAssembly of the program's own scripts may be compiled, as libxml2 is for the library-xsd tool (etalii.adp spec
     117, research R3); nothing else is evaluated */
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' wss:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-src 'self' https:",
  "frame-ancestors 'none'",
].join('; ');

/* The pages of their own that tools serve (build.mjs, tools/pages/<tool>/), as the visualization of a causal loop
   diagram serves its flow page: the one kind of page that may be framed, by a page of the program alone. It loads
   only what every page may load, its scripts from the program too, and frames nothing but the program's own pages. */
export const FRAMED = 'tools/pages/';
export const FRAMED_POLICY = CONTENT_SECURITY_POLICY.replace(
  "frame-ancestors 'none'",
  "frame-ancestors 'self'",
).replace("frame-src 'self' https:", "frame-src 'self'");

/* what every answer carries: no other site may frame a page, a page loads only what the policy names, and nothing is
   taken for another type or kept */
const HEADERS = {
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': CONTENT_SECURITY_POLICY,
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
};

/* The shared view of a collaboration, the worker of its page and the one that checks files for it: a tool that a guest agreed to run is run from its text,
   which the host sent (src/core/loader/sent.ts), at an address of the browser's own (blob:). No other page may. */
const GUEST = ['collaborate/index.html', 'worker/main.js', `${PACKAGES}/checks.js`];
export const GUEST_POLICY = CONTENT_SECURITY_POLICY.replace("script-src 'self'", "script-src 'self' blob:");

const hostsOf = (port: number): string[] => NAMES.map(name => `${name}:${port}`);
/* true where a request names the program's own address as the host it is for, or a name the deployment gives it */
export const ownHost = (host: string | undefined, port: number, deployment: Deployment = ON_THIS_COMPUTER): boolean =>
  !!host && (hostsOf(port).includes(host) || deployment.hosts.includes(host));
/* true where a WebSocket comes from a page the program served: of the same address the request is for, or of an
   origin the deployment trusts, for a host it answers */
export const ownOrigin = (
  origin: string | undefined,
  host: string | undefined,
  port: number,
  deployment: Deployment = ON_THIS_COMPUTER,
): boolean =>
  ownHost(host, port, deployment) &&
  (origin === `http://${host}` || (origin !== undefined && deployment.origins.includes(origin)));

/* the file of the pages an address asks for; a folder is its index.html */
export function fileOf(url: string): string | null {
  let path: string;
  try {
    path = decodeURIComponent(new URL(url, 'https://x').pathname);
  } catch {
    return null;
  }
  if (path.endsWith('/')) {
    path += 'index.html';
  }
  return path.slice(1);
}

function bind(server: HttpServer, port: number, address: string): Promise<boolean> {
  return new Promise((done, failed) => {
    const refused = (error: NodeJS.ErrnoException): void => {
      if (error.code === 'EADDRINUSE') {
        done(false);
      } else {
        failed(error);
      }
    };
    server.once('error', refused);
    server.listen(port, address, () => {
      server.off('error', refused);
      done(true);
    });
  });
}

/* Starts listening: on the port that is asked for, or on the first free one from the usual port on. portals are what
   it serves; a path is answered by the first of them that has it. Without them, pages gives the file of a path and
   attach serves a connection of a page, as the one portal at /storage. */
export async function listen(given: {
  port?: number;
  portals?: readonly Portal[];
  pages?: (path: string) => Page | undefined;
  attach?: (socket: Socket) => void;
  deployment?: Deployment;
  /* where the search for a free port begins, where no port is asked for: the usual port by default */
  from?: number;
}): Promise<Listening> {
  const deployment = given.deployment ?? ON_THIS_COMPUTER;
  const portals: readonly Portal[] =
    given.portals ??
    (given.pages && given.attach ? [{ pages: given.pages, storage: STORAGE_PATH, attach: given.attach }] : []);
  const pageOf = (file: string): Page | undefined => {
    for (const portal of portals) {
      const page = portal.pages(file);
      if (page) {
        return page;
      }
    }
    return undefined;
  };
  let port = 0;
  const server = createServer((request, response) => {
    /* a page that is served goes before work that nobody waits for (activity.ts) */
    asked()();
    const answer = (status: number, text: string): void => {
      response.writeHead(status, { ...HEADERS, 'Content-Type': 'text/plain; charset=utf-8' }).end(text);
    };
    /* whether the program answers, for what watches over it: it says nothing of the program and is asked by whatever
       name or address the watcher has, so it comes before the check of the host (ADP-RUNTIME-008) */
    if (request.url === HEALTH_PATH) {
      answer(200, 'ok');
      return;
    }
    if (!ownHost(request.headers.host, port, deployment)) {
      answer(403, 'This address is not served here.');
      return;
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      answer(405, 'Only pages are read here.');
      return;
    }
    const file = fileOf(request.url ?? '/');
    const page = file === null ? undefined : pageOf(file);
    if (!page) {
      answer(404, 'There is no such page.');
      return;
    }
    response.writeHead(page.status ?? 200, {
      ...HEADERS,
      ...(present(file, 'file').startsWith(FRAMED)
        ? { 'X-Frame-Options': 'SAMEORIGIN', 'Content-Security-Policy': FRAMED_POLICY }
        : {}),
      ...(GUEST.includes(present(file, 'file')) ? { 'Content-Security-Policy': GUEST_POLICY } : {}),
      'Content-Type': page.type,
      'Content-Length': page.body.byteLength,
    });
    response.end(request.method === 'HEAD' ? undefined : page.body);
  });
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 * 1024 });
  server.on('upgrade', (request: IncomingMessage, raw: Duplex, head: Buffer) => {
    const refuse = (status: string): void => {
      raw.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    };
    const { host, origin } = request.headers;
    if (!ownOrigin(origin, host, port, deployment)) {
      refuse('403 Forbidden');
      return;
    }
    const asked = new URL(request.url ?? '/', 'https://x').pathname;
    const portal = portals.find(portal => portal.storage === asked);
    if (!portal) {
      refuse('404 Not Found');
      return;
    }
    sockets.handleUpgrade(request, raw, head, ws => {
      const socket: Socket = {
        send: data => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(data);
          }
        },
        close: () => {
          ws.close();
        },
        onopen: null,
        onmessage: null,
        onclose: null,
      };
      portal.attach(socket);
      ws.on('message', (data: Buffer) => socket.onmessage?.(new Uint8Array(data)));
      ws.on('close', () => socket.onclose?.());
      /* a connection that breaks is closed, and never takes the program down */
      ws.on('error', () => {
        ws.terminate();
      });
    });
  });
  if (given.port) {
    if (!(await bind(server, given.port, deployment.address))) {
      throw new Error(`Port ${given.port} is in use on this computer.`);
    }
  } else {
    const first = given.from ?? DEFAULT_PORT;
    let at = first;
    while (!(await bind(server, at, deployment.address))) {
      if (++at > first + TRIED) {
        throw new Error(`No port from ${first} to ${first + TRIED} is free on this computer.`);
      }
    }
  }
  port = (server.address() as { port: number }).port;
  return {
    port,
    url:
      deployment.address === ADDRESS
        ? `http://${ADDRESS}:${port}/`
        : `http://${deployment.address.includes(':') ? `[${deployment.address}]` : deployment.address}:${port}/`,
    close: () =>
      new Promise(done => {
        for (const ws of sockets.clients) {
          ws.terminate();
        }
        server.close(() => {
          done();
        });
        server.closeAllConnections();
      }),
  };
}
