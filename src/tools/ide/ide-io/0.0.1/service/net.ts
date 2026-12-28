/* Calls to an address a person entered in a tool's own document, as a REST client's requests, for a tool that declares
   anyHost (ToolShared.io.anyHost): HTTP and HTTPS, HTTP/2 as gRPC speaks it, a WebSocket, TCP with or without TLS, and
   UDP. An answer is an answer whatever its status is; only where nothing answers is a call refused, in words that say
   what the network said.

   A program on a person's own computer calls whatever that computer reaches, its own servers among them. One that
   others reach runs no commands for them and calls no address of its own network for them either: every address a name
   leads to is held to be a public one at the moment it is connected to, so that a name that leads elsewhere the second
   time it is asked changes nothing. */
import { BlockList, type LookupFunction, type Socket, isIP } from 'node:net';
import { ioOffered } from './processes-of';
import { type LookupAddress, lookup } from 'node:dns';
import type { Readable } from 'node:stream';
import { Agent as HttpAgent, type IncomingMessage, request as httpRequest } from 'node:http';
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';
import { Agent as HttpsAgent, request as httpsRequest } from 'node:https';
import type { HttpAnswered, HttpAsked } from '../../../../../core/platform/service/tool-service';
import { leading, nth } from '../../../../../core/platform/present';
import { environment } from '../../../../../core/environment';

export type Pairs = Array<readonly [string, string]>;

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
    const [address, bits] = leading(net.split('/'), 2);
    OWN.addSubnet(address, Number(bits), family);
  }
}
/** Whether an address is one of a network of one's own, and no public one. */
export const isOwnAddress = (address: string): boolean =>
  OWN.check(nth(address.split('%'), 0), isIP(address) === 6 ? 'ipv6' : 'ipv4');

export const bare = (host: string): string => host.replace(/^\[|\]$/g, '');
const refusedAs = (host: string): Error =>
  new Error(`${host} is an address of this Plicea's own network, which it calls for nobody.`);
/* whether the program calls whatever its computer reaches: where it runs commands for its tools it is a person's own */
const reachesAll = (): boolean => ioOffered().processes;

/* finds the addresses of a name as the system does, and refuses one that is not to be called */
export const found: LookupFunction = (host, options, done) => {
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
export function held(host: string): void {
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
/* Why a connection failed, in words. */
export function failed(where: string, error: unknown): Error {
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
export const late = (where: string, ms: number): Error => new Error(`${where} did not answer within ${ms / 1000} s.`);

/* headers as Node gives them, a name and its value after each other */
export const pairsOf = (raw: readonly string[]): Pairs =>
  Array.from({ length: raw.length / 2 }, (_, at) => [raw[2 * at] ?? '', raw[2 * at + 1] ?? ''] as const);
/* headers as Node takes them: every value of a name together */
export function headersOf(pairs: ReadonlyArray<readonly [string, string]>): Record<string, string | string[]> {
  const made: Record<string, string | string[]> = Object.create(null) as Record<string, string | string[]>;
  for (const [name, value] of pairs) {
    const key = Object.keys(made).find(one => one.toLowerCase() === name.toLowerCase()) ?? name;
    const was = made[key];
    made[key] = was === undefined ? value : [...(Array.isArray(was) ? was : [was]), value];
  }
  return made;
}

/* reads a body to its end, or to the most there may be of it, or until it is stopped */
export function readTo(
  body: Readable,
  most: number,
  stopped: AbortSignal,
): Promise<{ bytes: Uint8Array; cut: boolean }> {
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
  const proxied: object = reachesAll() ? { proxyEnv: environment() } : {};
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

/* Sends a request over HTTP/1.1. */
export async function overHttp1(first: URL, asked: HttpAsked, stopped: AbortSignal): Promise<HttpAnswered> {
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
