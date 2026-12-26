/* Calls to an address a person entered in a tool's own document, as a REST client's requests, for a tool that declares
   anyHost (ToolShared.io.anyHost): HTTP and HTTPS, HTTP/2 as gRPC speaks it, a WebSocket, TCP with or without TLS, and
   UDP. An answer is an answer whatever its status is; only where nothing answers is a call refused, in words that say
   what the network said.

   A program on a person's own computer calls whatever that computer reaches, its own servers among them. One that
   others reach runs no commands for them and calls no address of its own network for them either: every address a name
   leads to is held to be a public one at the moment it is connected to, so that a name that leads elsewhere the second
   time it is asked changes nothing. */
import { createSocket } from 'node:dgram';
import { lookup, type LookupAddress } from 'node:dns';
import { request as httpRequest, Agent as HttpAgent, type IncomingMessage } from 'node:http';
import { connect as connectHttp2, constants } from 'node:http2';
import { request as httpsRequest, Agent as HttpsAgent } from 'node:https';
import { BlockList, connect as connectTcp, isIP, type LookupFunction, type Socket } from 'node:net';
import { connect as connectTls } from 'node:tls';
import type { Readable } from 'node:stream';
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';
import WebSocket from 'ws';
import type {
  HttpAnswered,
  HttpAsked,
  SocketAsked,
  SocketOpened,
  SocketTold,
  ToolCallIo,
  ToolDeclaring,
} from '../../../../../core/platform/service/tool-service';
import { ioOffered } from './public';

type Pairs = Array<readonly [string, string]>;

/* the addresses of a network of one's own: this computer, private networks, the link, those shared by a provider,
   and what is no address of one computer; with the IPv6 forms that hold an IPv4 address. ::ffff:0:0/96 is not among
   them: the list holds such an address to the IPv4 nets itself, and with that net it would hold every IPv4 address */
const OWN_NETS = {
  ipv4: '0.0.0.0/8 10.0.0.0/8 100.64.0.0/10 127.0.0.0/8 169.254.0.0/16 172.16.0.0/12 192.0.0.0/24 192.168.0.0/16 198.18.0.0/15 224.0.0.0/3',
  ipv6: '::/96 64:ff9b::/96 64:ff9b:1::/48 2002::/16 fc00::/7 fe80::/10 fec0::/10 ff00::/8',
} as const;
const OWN = new BlockList();
for (const family of ['ipv4', 'ipv6'] as const) {
  for (const net of OWN_NETS[family].split(' ')) {
    const [address, bits] = net.split('/');
    OWN.addSubnet(address, Number(bits), family);
  }
}
/** Whether an address is one of a network of one's own, and no public one. */
export const isOwnAddress = (address: string): boolean =>
  OWN.check(address.split('%')[0], isIP(address) === 6 ? 'ipv6' : 'ipv4');

const bare = (host: string): string => host.replace(/^\[|\]$/g, '');
const refusedAs = (host: string): Error =>
  new Error(`${host} is an address of this Plicea's own network, which it calls for nobody.`);
/* whether the program calls whatever its computer reaches: where it runs commands for its tools it is a person's own */
const reachesAll = (): boolean => ioOffered().processes;

/* finds the addresses of a name as the system does, and refuses one that is not to be called */
const found: LookupFunction = (host, options, done) => {
  lookup(host, { ...options, all: true }, (error, addresses: LookupAddress[]) => {
    if (error) {
      done(error, '', 4);
      return;
    }
    if (!reachesAll() && addresses.some(one => isOwnAddress(one.address))) {
      done(refusedAs(host), '', 4);
      return;
    }
    const [first] = addresses;
    if (options.all) {
      done(null, addresses);
    } else if (first) {
      done(null, first.address, first.family);
    } else {
      done(new Error(`${host} has no address.`), '', 4);
    }
  });
};
/* an address that is written as numbers is looked up nowhere, so it is held here */
function held(host: string): void {
  if (!reachesAll() && isIP(bare(host)) && isOwnAddress(bare(host))) {
    throw refusedAs(bare(host));
  }
}

/* what went wrong, in words a person can act on; the network's own words where there are none better */
const WORDS: Readonly<Record<string, string>> = {
  ENOTFOUND: 'no computer has that name',
  EAI_AGAIN: 'the name could not be looked up',
  ECONNREFUSED: 'nothing listens there',
  ECONNRESET: 'the connection was broken off',
  EHOSTUNREACH: 'it cannot be reached',
  ENETUNREACH: 'its network cannot be reached',
  ETIMEDOUT: 'it does not answer',
  DEPTH_ZERO_SELF_SIGNED_CERT: 'its certificate is signed by itself',
  SELF_SIGNED_CERT_IN_CHAIN: 'its certificate is not one this computer trusts',
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: 'its certificate is not one this computer trusts',
  UNABLE_TO_GET_ISSUER_CERT_LOCALLY: 'its certificate is not one this computer trusts',
  CERT_HAS_EXPIRED: 'its certificate has expired',
  ERR_TLS_CERT_ALTNAME_INVALID: 'its certificate is of another name',
  ERR_SSL_WRONG_VERSION_NUMBER: 'it speaks no TLS there',
  EPROTO: 'it speaks no TLS there that this computer knows',
};
function failed(where: string, error: unknown): Error {
  interface Failure {
    readonly code?: string;
    readonly errors?: readonly Failure[];
    readonly cause?: Failure;
  }
  const { code, errors, cause } = (error ?? {}) as Failure;
  /* HTTP/2 says that its stream was cancelled, and keeps why behind it */
  const said = WORDS[code ?? ''] ?? WORDS[errors?.[0]?.code ?? ''] ?? WORDS[cause?.code ?? ''];
  const words = said ?? (error instanceof Error ? error.message : String(error));
  return new Error(`${where} cannot be called: ${words.replace(/\.$/, '')}.`);
}
const late = (where: string, ms: number): Error => new Error(`${where} did not answer within ${ms / 1000} s.`);

/* headers as Node gives them, a name and its value after each other */
const pairsOf = (raw: readonly string[]): Pairs =>
  Array.from({ length: raw.length / 2 }, (_, at) => [raw[2 * at] ?? '', raw[2 * at + 1] ?? ''] as const);
/* headers as Node takes them: every value of a name together */
function headersOf(pairs: ReadonlyArray<readonly [string, string]>): Record<string, string | string[]> {
  const made: Record<string, string | string[]> = Object.create(null) as Record<string, string | string[]>;
  for (const [name, value] of pairs) {
    const key = Object.keys(made).find(one => one.toLowerCase() === name.toLowerCase()) ?? name;
    const was = made[key];
    made[key] = was === undefined ? value : [...(Array.isArray(was) ? was : [was]), value];
  }
  return made;
}

/* reads a body to its end, or to the most there may be of it, or until it is stopped */
function readTo(body: Readable, most: number, stopped: AbortSignal): Promise<{ bytes: Uint8Array; cut: boolean }> {
  return new Promise((done, refuse) => {
    const chunks: Buffer[] = [];
    let size = 0;
    const end = (cut: boolean): void => {
      done({ bytes: new Uint8Array(Buffer.concat(chunks).subarray(0, most)), cut });
      if (cut) {
        body.destroy();
      }
    };
    body.on('data', (chunk: Buffer) => {
      chunks.push(chunk);
      size += chunk.length;
      if (size > most) {
        end(true);
      }
    });
    body.once('end', () => {
      end(false);
    });
    body.once('error', refuse);
    stopped.addEventListener('abort', () => {
      end(true);
    });
  });
}

/* a body that was packed for its way, unpacked */
function unpacked(answer: IncomingMessage): Readable {
  const packed = (answer.headers['content-encoding'] ?? '').trim().toLowerCase();
  const by =
    packed === 'gzip' || packed === 'x-gzip'
      ? createGunzip()
      : packed === 'br'
        ? createBrotliDecompress()
        : packed === 'deflate'
          ? createInflate()
          : undefined;
  if (!by || answer.statusCode === 204 || answer.statusCode === 304) {
    return answer;
  }
  answer.once('error', error => by.destroy(error));
  return answer.pipe(by);
}

/* The proxy the computer is set to use for the network, for a program on a person's own computer; one that others reach
   connects by itself, since what a proxy connects to is not held to be a public address. */
const agentOf = (secure: boolean, untrusted: boolean) => {
  /* Node 22.21 and later take proxyEnv, which its types do not say yet */
  const proxied: object = reachesAll() ? { proxyEnv: process.env } : {};
  return secure ? new HttpsAgent({ ...proxied, rejectUnauthorized: !untrusted }) : new HttpAgent(proxied);
};

/* what one request was answered, without following where that leads */
function askedOnce(url: URL, asked: HttpAsked, stopped: AbortSignal): Promise<Omit<HttpAnswered, 'redirects'>> {
  held(url.hostname);
  const secure = url.protocol === 'https:';
  const started = performance.now();
  const since = (): number => Math.round((performance.now() - started) * 10) / 10;
  const took: { lookup?: number; connect?: number; secure?: number; first?: number } = {};
  const agent = agentOf(secure, !!asked.untrusted);
  return new Promise((done, refuse) => {
    const asking = (secure ? httpsRequest : httpRequest)(url, {
      method: asked.method,
      headers: headersOf(asked.headers),
      agent,
      lookup: found,
      signal: stopped,
    });
    asking.on('socket', (socket: Socket) => {
      socket.once('lookup', () => (took.lookup = since()));
      socket.once('connect', () => (took.connect = since()));
      socket.once('secureConnect', () => (took.secure = since()));
    });
    asking.once('error', refuse);
    asking.once('response', answer => {
      took.first = since();
      readTo(unpacked(answer), asked.most, stopped).then(({ bytes, cut }) => {
        done({
          status: answer.statusCode ?? 0,
          reason: answer.statusMessage ?? '',
          version: answer.httpVersion,
          address: url.href,
          headers: pairsOf(answer.rawHeaders),
          trailers: pairsOf(answer.rawTrailers),
          body: bytes,
          cut,
          took: { ...took, all: since() },
        });
      }, refuse);
    });
    asking.end(asked.body);
  }).finally(() => {
    agent.destroy();
  }) as Promise<Omit<HttpAnswered, 'redirects'>>;
}

const LEADS = new Set([301, 302, 303, 307, 308]);
const MOST_REDIRECTS = 10;
/* what is not told to another server than it was meant for */
const OWN_HEADERS = /^(authorization|cookie|proxy-authorization)$/i;
const BODY_HEADERS = /^(content-|transfer-encoding$)/i;

async function overHttp1(first: URL, asked: HttpAsked, stopped: AbortSignal): Promise<HttpAnswered> {
  let url = first;
  let now = asked;
  for (let redirects = 0; ; redirects++) {
    const answer = await askedOnce(url, now, stopped);
    const to = answer.headers.find(([name]) => name.toLowerCase() === 'location')?.[1];
    if (!asked.follow || !LEADS.has(answer.status) || !to || redirects === MOST_REDIRECTS) {
      return { ...answer, redirects };
    }
    const next = new URL(to, url);
    if (next.protocol !== 'http:' && next.protocol !== 'https:') {
      return { ...answer, redirects };
    }
    const isElsewhere = next.origin !== url.origin;
    const isRead =
      now.method !== 'HEAD' && (answer.status === 303 || (answer.status < 303 && now.method.toUpperCase() === 'POST'));
    now = {
      ...now,
      method: isRead ? 'GET' : now.method,
      headers: now.headers.filter(
        ([name]) =>
          name.toLowerCase() !== 'host' &&
          !(isElsewhere && OWN_HEADERS.test(name)) &&
          !(isRead && BODY_HEADERS.test(name)),
      ),
      body: isRead ? undefined : now.body,
    };
    url = next;
  }
}

/* one request over HTTP/2, with its trailers, in which gRPC says how a call ended */
function overHttp2(url: URL, asked: HttpAsked, stopped: AbortSignal): Promise<HttpAnswered> {
  held(url.hostname);
  const started = performance.now();
  const since = (): number => Math.round((performance.now() - started) * 10) / 10;
  const took: { connect?: number; first?: number } = {};
  return new Promise((done, refuse) => {
    const port = Number(url.port) || (url.protocol === 'https:' ? 443 : 80);
    const host = bare(url.hostname);
    const session = connectHttp2(url.origin, {
      createConnection: () =>
        url.protocol === 'https:'
          ? connectTls({
              host,
              port,
              lookup: found,
              ALPNProtocols: ['h2'],
              rejectUnauthorized: !asked.untrusted,
              ...(isIP(host) ? {} : { servername: host }),
            })
          : connectTcp({ host, port, lookup: found }),
    });
    const fails = (error: unknown): void => {
      session.destroy();
      refuse(error instanceof Error ? error : new Error(String(error)));
    };
    session.once('error', fails);
    session.once('connect', () => (took.connect = since()));
    const stream = session.request({
      [constants.HTTP2_HEADER_METHOD]: asked.method,
      [constants.HTTP2_HEADER_PATH]: url.pathname + url.search,
      ...headersOf(asked.headers.map(([name, value]) => [name.toLowerCase(), value] as const)),
    });
    let status = 0;
    let headers: Pairs = [];
    let trailers: Pairs = [];
    const plain = (raw: readonly string[]): Pairs => pairsOf(raw).filter(([name]) => !name.startsWith(':'));
    stream.once('response', (given, _flags, raw?: readonly string[]) => {
      took.first = since();
      status = Number(given[constants.HTTP2_HEADER_STATUS] ?? 0);
      headers = plain(raw ?? []);
    });
    stream.once('trailers', (_given, _flags, raw?: readonly string[]) => {
      trailers = plain(raw ?? []);
    });
    stream.once('error', fails);
    stopped.addEventListener('abort', () => {
      if (!status) {
        fails(stopped.reason);
      }
    });
    readTo(stream, asked.most, stopped).then(({ bytes, cut }) => {
      if (!status && cut) {
        return;
      }
      session.destroy();
      done({
        status,
        reason: '',
        version: '2',
        address: url.href,
        redirects: 0,
        headers,
        trailers,
        body: bytes,
        cut,
        took: { ...took, all: since() },
      });
    }, fails);
    stream.end(asked.body);
  });
}

async function called(asked: HttpAsked): Promise<HttpAnswered> {
  let url: URL;
  try {
    url = new URL(asked.address);
  } catch {
    throw new Error(`"${asked.address}" is no address: it starts with https:// or http://.`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`${asked.address} is called over http or https, not ${url.protocol.replace(':', '')}.`);
  }
  const stopping = new AbortController();
  const timer = setTimeout(() => {
    stopping.abort(late(url.host, asked.timeoutMs));
  }, asked.timeoutMs);
  try {
    return await (asked.http2 ? overHttp2 : overHttp1)(url, asked, stopping.signal);
  } catch (error) {
    throw stopping.signal.aborted ? (stopping.signal.reason as Error) : failed(url.host, error);
  } finally {
    clearTimeout(timer);
  }
}

/* a connection that is on its way: it opens in time, or is refused; what ends it later is told once */
function opening(
  where: string,
  timeoutMs: number,
  told: SocketTold,
  start: (says: { open: (one: SocketOpened) => void; ended: (why: string, error?: unknown) => void }) => () => void,
): Promise<SocketOpened> {
  return new Promise((done, refuse) => {
    let state: 'waits' | 'open' | 'ended' = 'waits';
    let stop = (): void => undefined;
    const timer = setTimeout(() => {
      if (state === 'waits') {
        state = 'ended';
        stop();
        refuse(late(where, timeoutMs));
      }
    }, timeoutMs);
    stop = start({
      open: one => {
        if (state === 'waits') {
          state = 'open';
          clearTimeout(timer);
          done(one);
        }
      },
      ended: (why, error) => {
        const was = state;
        state = 'ended';
        clearTimeout(timer);
        if (was === 'waits') {
          refuse(failed(where, error ?? new Error(why || 'the connection was closed')));
        } else if (was === 'open') {
          told.closed(why || (error ? failed(where, error).message : ''));
        }
      },
    });
  });
}

function openWebSocket(asked: SocketAsked, url: URL, told: SocketTold): Promise<SocketOpened> {
  if (url.protocol !== 'ws:' && url.protocol !== 'wss:') {
    throw new Error(`"${asked.address}" is no address of a WebSocket: it starts with wss:// or ws://.`);
  }
  held(url.hostname);
  return opening(url.host, asked.timeoutMs, told, ({ open, ended }) => {
    const socket = new WebSocket(url, [...(asked.protocols ?? [])], {
      headers: headersOf(asked.headers ?? []),
      lookup: found,
      rejectUnauthorized: !asked.untrusted,
      maxPayload: MOST_MESSAGE,
    });
    let wrong: unknown;
    socket.on('open', () => {
      open({
        said: socket.protocol ? `with the subprotocol ${socket.protocol}` : '',
        send: data => {
          socket.send(data);
        },
        close: () => {
          socket.close(1000);
        },
      });
    });
    socket.on('message', (data: Buffer, isBinary: boolean) => {
      told.heard(isBinary ? new Uint8Array(data) : data.toString('utf8'));
    });
    socket.on('error', error => (wrong = error));
    socket.on('close', (code, reason) => {
      const said = reason.toString();
      ended(wrong ? '' : `code ${code}${said ? `, ${said}` : ''}`, wrong);
    });
    return () => {
      socket.terminate();
    };
  });
}
const MOST_MESSAGE = 16 * 1024 * 1024;

/* the host and the port of tcp://example.org:43 */
function placeOf(asked: SocketAsked, url: URL): { host: string; port: number; where: string } {
  const port = Number(url.port);
  if (url.protocol !== `${asked.kind}:` || !url.hostname || !port) {
    throw new Error(`"${asked.address}" names no host and port, as ${asked.kind}://example.org:7.`);
  }
  held(url.hostname);
  return { host: bare(url.hostname), port, where: url.host };
}
function openTcp(asked: SocketAsked, url: URL, told: SocketTold): Promise<SocketOpened> {
  const { host, port, where } = placeOf(asked, url);
  return opening(where, asked.timeoutMs, told, ({ open, ended }) => {
    const socket = asked.secure
      ? connectTls({
          host,
          port,
          lookup: found,
          rejectUnauthorized: !asked.untrusted,
          ...(isIP(host) ? {} : { servername: host }),
        })
      : connectTcp({ host, port, lookup: found });
    let wrong: unknown;
    socket.once(asked.secure ? 'secureConnect' : 'connect', () => {
      open({
        said: `at ${socket.remoteAddress ?? host}`,
        send: data => {
          socket.write(data);
        },
        close: () => {
          socket.destroy();
        },
      });
    });
    socket.on('data', (data: Buffer) => {
      told.heard(new Uint8Array(data));
    });
    socket.once('error', error => (wrong = error));
    socket.once('close', () => {
      ended('', wrong);
    });
    return () => {
      socket.destroy();
    };
  });
}
/* UDP has no connection: a socket is joined to one address, so that it hears that address alone, and is told where
   nothing listens there */
function openUdp(asked: SocketAsked, url: URL, told: SocketTold): Promise<SocketOpened> {
  const { host, port, where } = placeOf(asked, url);
  return opening(where, asked.timeoutMs, told, ({ open, ended }) => {
    let socket: ReturnType<typeof createSocket> | undefined;
    let isLeft = false;
    found(host, { family: 0 }, (error, address, family) => {
      if (error || isLeft) {
        ended('', error ?? undefined);
        return;
      }
      const at = typeof address === 'string' ? address : (address[0]?.address ?? '');
      const made = createSocket(family === 6 ? 'udp6' : 'udp4');
      socket = made;
      let wrong: unknown;
      made.on('message', data => {
        told.heard(new Uint8Array(data));
      });
      made.on('error', problem => {
        wrong = problem;
        made.close();
      });
      made.once('close', () => {
        socket = undefined;
        ended('', wrong);
      });
      made.connect(port, at, () => {
        open({
          said: `at ${at}`,
          send: data => {
            made.send(data);
          },
          close: () => {
            socket?.close();
          },
        });
      });
    });
    return () => {
      isLeft = true;
      socket?.close();
    };
  });
}

/** The calls of a tool that calls what a person entered: refused for a tool that does not declare it (io.anyHost), and
    where the program reaches no network for its tools. */
export function callsOf(tool: ToolDeclaring): Pick<ToolCallIo, 'call' | 'open'> {
  const allowed = (address: string): void => {
    const name = tool.kind?.called ?? tool.named?.label ?? 'a tool';
    if (!ioOffered().network) {
      throw new Error(`This Plicea reaches no network for its tools, so ${name} cannot call ${address}.`);
    }
    if (!tool.io?.anyHost) {
      throw new Error(`${name} calls ${address}, which it does not declare (io.anyHost in its tool.ts).`);
    }
  };
  return {
    call: async asked => {
      allowed(asked.address);
      return called(asked);
    },
    open: async (asked, told) => {
      allowed(asked.address);
      let url: URL;
      try {
        url = new URL(asked.address);
      } catch {
        throw new Error(`"${asked.address}" is no address.`);
      }
      return (asked.kind === 'websocket' ? openWebSocket : asked.kind === 'tcp' ? openTcp : openUdp)(asked, url, told);
    },
  };
}
