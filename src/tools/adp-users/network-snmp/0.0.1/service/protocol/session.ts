/* A conversation with the agent of one device: a request is sent as its version of SNMP writes it, sent again where no
   answer comes, and its answer is held to the request it answers. A datagram that is no answer to it is passed over,
   since anybody can send one. */
import type { SocketAsked, SocketOpened, SocketTold } from '../../../../../../core/platform/service/tool-service';
import type { Auth, Device, Held, Privacy } from '../../document';
import { compareOids, isUnder } from '../../format/oid';
import { encoded, integer, joined, octets, Reader, TAG } from './ber';
import { ASK, errorSaid, pduOf, pduRead, type Answered, type Asked } from './pdu';
import { cryptoOfNode, type Crypto, hidden, keyOf, shown, signatureSize, signed } from './usm';
import { nth } from '../../../../../../core/platform/present';

/** What a device is spoken to with. */
export interface Speaking {
  readonly address: string;
  readonly version: Device['version'];
  readonly community: string;
  /** what the community is called where it is not the one the device is read with */
  readonly calledCommunity?: string | undefined;
  readonly user?: string | undefined;
  readonly auth?: Auth | undefined;
  readonly authPassword?: string | undefined;
  readonly privacy?: Privacy | undefined;
  readonly privacyPassword?: string | undefined;
  readonly context?: string | undefined;
  /** how long an answer is waited for before the request is sent again, and how often it is sent */
  readonly timeoutMs: number;
  readonly tries?: number;
}
type Open = (asked: SocketAsked, told: SocketTold) => Promise<SocketOpened>;
/** Nothing answered: a device that is off, or one that does not know the community. */
export class NoAnswer extends Error {}
/** The device answered with an error, of the object with this number where it says of which. */
export class Refused extends Error {
  readonly error: number;
  readonly oid?: string | undefined;
  constructor(error: number, oid?: string) {
    super(errorSaid(error));
    this.error = error;
    this.oid = oid;
  }
}
const TOO_BIG = 1;
const NO_SUCH_NAME = 2;
const MOST_SIZE = 65_507;

/* an engine as it said itself: who it is, how often it started and for how long it has run, and when it said so */
interface Engine {
  readonly id: Uint8Array;
  boots: number;
  time: number;
  at: number;
  authKey?: Uint8Array;
  privacyKey?: Uint8Array;
}
const FLAGS = { signed: 1, hidden: 2, answers: 4 } as const;
const USM = 3;
/* what an engine says of a message it does not take (RFC 3414, section 3.2) */
const REPORTS: Readonly<Record<string, string>> = {
  '1.3.6.1.6.3.15.1.1.1':
    'the device does not take messages of this security: check the authentication and the privacy',
  '1.3.6.1.6.3.15.1.1.3': 'the device does not know this user',
  '1.3.6.1.6.3.15.1.1.5': 'the authentication password or its method is not the one the device has',
  '1.3.6.1.6.3.15.1.1.6': 'the privacy password or its method is not the one the device has',
};
const OUTSIDE_TIME = '1.3.6.1.6.3.15.1.1.2';
const isAlike = (a: Uint8Array, b: Uint8Array): boolean => {
  let differs = a.length ^ b.length;
  for (let at = 0; at < Math.min(a.length, b.length); at++) {
    differs |= nth(a, at) ^ nth(b, at);
  }
  return differs === 0;
};

/** A conversation with one device: it asks, waits, asks again, and answers what the device said. */
export class Session {
  private socket: SocketOpened | undefined;
  private heard: ((data: Uint8Array) => void) | undefined;
  private ended: ((why: string) => void) | undefined;
  private engine: Engine | undefined;
  private crypto: Crypto | undefined;
  private last = nth(globalThis.crypto.getRandomValues(new Uint32Array(1)), 0) & 0x3fffffff;
  private readonly open: Open;
  private readonly by: Speaking;
  constructor(open: Open, by: Speaking) {
    this.open = open;
    this.by = by;
  }
  close(): void {
    this.socket?.close();
    this.socket = undefined;
  }

  /** The values of objects; one that is not there is a value of the type none. */
  async get(oids: readonly string[]): Promise<Held[]> {
    const found: Held[] = [];
    for (let at = 0; at < oids.length; at += 20) {
      found.push(...(await this.some(oids.slice(at, at + 20))));
    }
    return found;
  }
  /* an agent of the first version refuses a request whole for one object it has not, and a small one refuses many at once:
     then each half is asked for itself */
  private async some(oids: readonly string[]): Promise<readonly Held[]> {
    const { error, index, values } = await this.ask({ ask: 'get', oids: oids.map(oid => ({ oid })) });
    if (!error) {
      return values;
    }
    if (oids.length > 1 && (error === TOO_BIG || error === NO_SUCH_NAME)) {
      const half = Math.ceil(oids.length / 2);
      return [...(await this.some(oids.slice(0, half))), ...(await this.some(oids.slice(half)))];
    }
    if (error === NO_SUCH_NAME) {
      return [{ oid: nth(oids, 0), type: 'none', value: '' }];
    }
    throw new Refused(error, oids[index - 1]);
  }
  /** Sets objects, all of them or none. */
  async set(asked: Asked['oids']): Promise<void> {
    const { error, index } = await this.ask({ ask: 'set', oids: asked });
    if (error) {
      throw new Refused(error, asked[index - 1]?.oid);
    }
  }
  /** Everything a device has under a number, in its order, up to a number of values and a time. */
  async walk(root: string, most: number, until = Number.POSITIVE_INFINITY): Promise<{ values: Held[]; cut: boolean }> {
    const values: Held[] = [];
    let from = root;
    let rows = 25;
    const isFirst = this.by.version === '1';
    for (;;) {
      if (Date.now() > until) {
        return { values, cut: true };
      }
      const { error, values: heard } = await this.ask({
        ask: isFirst ? 'next' : 'bulk',
        oids: [{ oid: from }],
        rows,
      });
      if (error === TOO_BIG && rows > 1) {
        rows = Math.ceil(rows / 2);
        continue;
      }
      if (error === NO_SUCH_NAME && isFirst) {
        break;
      }
      if (error) {
        throw new Refused(error);
      }
      const before = from;
      let isOver = !heard.length;
      for (const one of heard) {
        if (one.type === 'none' || !isUnder(one.oid, root)) {
          isOver = true;
          break;
        }
        if (compareOids(one.oid, from) <= 0) {
          throw new Error(`The device goes round in its objects: after ${from} it answers ${one.oid}.`);
        }
        if (values.length >= most) {
          return { values, cut: true };
        }
        values.push(one);
        from = one.oid;
      }
      if (isOver || from === before) {
        break;
      }
    }
    /* a number of one value has nothing under it, and is asked for itself */
    if (!values.length) {
      const own = (await this.get([root])).filter(one => one.type !== 'none');
      return { values: own, cut: false };
    }
    return { values, cut: false };
  }

  private async ask(asked: Asked): Promise<Answered> {
    if (this.by.version !== '3') {
      const id = this.nextId();
      const message = encoded(
        TAG.sequence,
        integer(this.by.version === '1' ? 0 : 1),
        octets(this.by.community),
        pduOf(asked, id),
      );
      return this.exchange(message, data => {
        const parts = new Reader(data).inside();
        parts.number();
        parts.next(TAG.octets);
        const answer = pduRead(parts);
        return answer.id === id ? answer : undefined;
      });
    }
    if (!this.engine) {
      await this.discover();
    }
    let answer = await this.askThree(asked);
    /* the device started again, or its clock and ours went apart: it said its time, by which it is asked once more */
    if (answer.tag === ASK.report && answer.values[0]?.oid.startsWith(OUTSIDE_TIME)) {
      answer = await this.askThree(asked);
    }
    if (answer.tag === ASK.report) {
      const said = answer.values[0]?.oid ?? '';
      const why = Object.entries(REPORTS).find(([oid]) => isUnder(said, oid))?.[1];
      throw new Error(
        why ? `${nth(why, 0).toUpperCase()}${why.slice(1)}.` : `The device did not take the message (${said}).`,
      );
    }
    return answer;
  }
  /* asks a device who it is, as every conversation of SNMPv3 begins */
  private async discover(): Promise<void> {
    this.crypto ??= await cryptoOfNode();
    await this.askThree({ ask: 'get', oids: [] }, true);
    const { engine, crypto } = this;
    if (!engine) {
      throw new Error('The device did not say who it is, which SNMPv3 begins with.');
    }
    const { auth, privacy, authPassword, privacyPassword } = this.by;
    if (auth) {
      if (!authPassword) {
        throw new Error('The authentication password is not set. Set it under Connection.');
      }
      engine.authKey = keyOf(crypto, auth, authPassword, engine.id);
      if (privacy) {
        if (!privacyPassword) {
          throw new Error('The privacy password is not set. Set it under Connection.');
        }
        engine.privacyKey = keyOf(crypto, auth, privacyPassword, engine.id);
      }
    }
  }
  private async askThree(asked: Asked, first = false): Promise<Answered> {
    const id = this.nextId();
    const { engine, crypto, by } = this;
    if (!crypto) {
      throw new Error('This Plicea has no ciphers for SNMPv3.');
    }
    const authKey = first ? undefined : engine?.authKey;
    const privacyKey = first ? undefined : engine?.privacyKey;
    const boots = first ? 0 : (engine?.boots ?? 0);
    const time = first || !engine ? 0 : engine.time + Math.floor((Date.now() - engine.at) / 1000);
    const engineId = first || !engine ? new Uint8Array() : engine.id;
    const scoped = encoded(TAG.sequence, octets(engineId), octets(first ? '' : (by.context ?? '')), pduOf(asked, id));
    const cover =
      privacyKey && by.privacy ? hidden(crypto, by.privacy, privacyKey, scoped, { boots, time }) : undefined;
    const flags = FLAGS.answers | (authKey && by.auth ? FLAGS.signed : 0) | (cover ? FLAGS.hidden : 0);
    const size = authKey && by.auth ? signatureSize(by.auth) : 0;
    /* the signature is of the whole message with noughts in its place, which it then takes */
    const written = (signature: Uint8Array): Uint8Array =>
      encoded(
        TAG.sequence,
        integer(3),
        encoded(TAG.sequence, integer(id), integer(MOST_SIZE), octets(Uint8Array.from([flags])), integer(USM)),
        octets(
          encoded(
            TAG.sequence,
            octets(engineId),
            integer(boots),
            integer(time),
            octets(first ? '' : (by.user ?? '')),
            octets(signature),
            octets(cover?.salt ?? new Uint8Array()),
          ),
        ),
        cover ? octets(cover.data) : scoped,
      );
    const blank = written(new Uint8Array(size));
    const message = authKey && by.auth ? written(signed(crypto, by.auth, authKey, blank)) : blank;
    return this.exchange(message, data => this.readThree(data, id, first));
  }
  /* reads a message of SNMPv3 and learns the engine's times from it; undefined where it answers another request */
  private readThree(data: Uint8Array, id: number, first: boolean): Answered | undefined {
    const { by, crypto, engine } = this;
    const parts = new Reader(data).inside();
    if (parts.number() !== 3 || !crypto) {
      return undefined;
    }
    const head = parts.inside();
    if (head.number() !== id) {
      return undefined;
    }
    head.next();
    const flags = head.next(TAG.octets).content[0] ?? 0;
    const security = parts.inside(TAG.octets).inside();
    const engineId = security.next(TAG.octets).content;
    const boots = security.number();
    const time = security.number();
    security.next(TAG.octets);
    const signature = security.next(TAG.octets);
    const salt = security.next(TAG.octets).content;
    const isSigned = (flags & FLAGS.signed) !== 0;
    if (isSigned && engine?.authKey && by.auth) {
      const blank = data.slice();
      blank.fill(0, signature.at, signature.at + signature.content.length);
      if (!isAlike(signed(crypto, by.auth, engine.authKey, blank), signature.content)) {
        return undefined;
      }
    }
    let body = parts;
    if (flags & FLAGS.hidden) {
      if (!engine?.privacyKey || !by.privacy) {
        return undefined;
      }
      const plain = shown(crypto, by.privacy, engine.privacyKey, parts.next(TAG.octets).content, salt, { boots, time });
      body = new Reader(plain);
    }
    const scoped = body.inside();
    scoped.next(TAG.octets);
    scoped.next(TAG.octets);
    const answer = pduRead(scoped);
    /* an answer that should be signed and is not was sent by somebody else; a report may be bare */
    if (answer.tag !== ASK.report && engine?.authKey && !isSigned) {
      return undefined;
    }
    if (first && !engine) {
      this.engine = { id: engineId.slice(), boots, time, at: Date.now() };
    } else if (engine && (isSigned || !engine.authKey)) {
      engine.boots = boots;
      engine.time = time;
      engine.at = Date.now();
    }
    return answer;
  }

  private nextId(): number {
    this.last = (this.last + 1) & 0x7fffffff;
    return this.last;
  }
  /* sends a message, again where no answer comes, and answers the first datagram that is one to it */
  private async exchange(message: Uint8Array, read: (data: Uint8Array) => Answered | undefined): Promise<Answered> {
    const { address, timeoutMs, tries = 3 } = this.by;
    this.socket ??= await this.open(
      { kind: 'udp', address: `udp://${address}`, timeoutMs },
      {
        heard: data => {
          this.heard?.(typeof data === 'string' ? new TextEncoder().encode(data) : joined(data));
        },
        closed: why => {
          this.socket = undefined;
          this.ended?.(why);
        },
      },
    );
    for (let at = 0; at < tries; at++) {
      const answer = await new Promise<Answered | undefined>((resolve, reject) => {
        const timer = setTimeout(() => {
          resolve(undefined);
        }, timeoutMs);
        this.ended = why => {
          clearTimeout(timer);
          reject(new NoAnswer(`${address} does not take SNMP${why ? `: ${why}` : ''}.`));
        };
        this.heard = data => {
          let found: Answered | undefined;
          try {
            found = read(data);
          } catch {
            /* no message of SNMP, or none that is whole: the answer may still come */
            return;
          }
          if (found) {
            clearTimeout(timer);
            resolve(found);
          }
        };
        this.socket?.send(message);
      });
      this.heard = undefined;
      this.ended = undefined;
      if (answer) {
        return answer;
      }
    }
    throw new NoAnswer(
      `${address} did not answer. It is off, SNMP is off on it, or ${this.by.version === '3' ? 'something between keeps the datagrams' : `it does not know the ${this.by.calledCommunity ?? 'community'}`}.`,
    );
  }
}
