/* The bytes SNMP is written in: ASN.1 by the Basic Encoding Rules (X.690), as far as SNMP uses them (RFC 3417, section 8).
   A value is a tag, a length and its octets. Reading holds every length to the bytes there are, since what arrives
   comes from anybody. */
import type { Held, SettableForm, ValueForm } from '../../document';
import { partsOf } from '../../format/oid';
import { leading, nth, present } from '../../../../../../core/platform/present';

export const TAG = {
  integer: 0x02,
  octets: 0x04,
  none: 0x05,
  oid: 0x06,
  sequence: 0x30,
  address: 0x40,
  counter: 0x41,
  gauge: 0x42,
  ticks: 0x43,
  opaque: 0x44,
  counter64: 0x46,
  noObject: 0x80,
  noInstance: 0x81,
  endOfView: 0x82,
} as const;

export const joined = (...parts: readonly Uint8Array[]): Uint8Array => {
  const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
};
const lengthOf = (length: number): number[] => {
  if (length < 0x80) {
    return [length];
  }
  const octets: number[] = [];
  for (let left = length; left; left = Math.floor(left / 256)) {
    octets.unshift(left % 256);
  }
  return [0x80 | octets.length, ...octets];
};
export const encoded = (tag: number, ...content: readonly Uint8Array[]): Uint8Array => {
  const body = joined(...content);
  return joined(Uint8Array.from([tag, ...lengthOf(body.length)]), body);
};
/** A whole number in as few octets as say it with its sign. */
export function integer(value: number | bigint, tag: number = TAG.integer): Uint8Array {
  let left = BigInt(value);
  const octets: number[] = [];
  do {
    octets.unshift(Number(left & 0xffn));
    left >>= 8n;
  } while (!((left === 0n && nth(octets, 0) < 0x80) || (left === -1n && nth(octets, 0) >= 0x80)));
  return encoded(tag, Uint8Array.from(octets));
}
export const octets = (value: Uint8Array | string): Uint8Array =>
  encoded(TAG.octets, typeof value === 'string' ? new TextEncoder().encode(value) : value);
/** The octets of the number of an object. */
export function oid(value: string): Uint8Array {
  const parts = partsOf(value);
  if (!parts || parts.length < 2) {
    throw new Error(`"${value}" is no object identifier.`);
  }
  const [first, second, ...others] = leading(parts, 2);
  const bytes: number[] = [];
  for (const part of [40 * first + second, ...others]) {
    const group = [part % 128];
    for (let left = Math.floor(part / 128); left; left = Math.floor(left / 128)) {
      group.unshift(0x80 | (left % 128));
    }
    bytes.push(...group);
  }
  return encoded(TAG.oid, Uint8Array.from(bytes));
}
export const nothing = (): Uint8Array => encoded(TAG.none);
export const fromHex = (hex: string): Uint8Array =>
  Uint8Array.from(hex ? hex.split(':').map(byte => Number.parseInt(byte, 16)) : []);
export const toHex = (bytes: Uint8Array): string =>
  Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join(':');
/** A value that is set, as its type says it. */
export function valued(type: SettableForm, value: string): Uint8Array {
  switch (type) {
    case 'integer':
      return integer(Number(value));
    case 'gauge':
      return integer(Number(value), TAG.gauge);
    case 'ticks':
      return integer(Number(value), TAG.ticks);
    case 'text':
      return octets(value);
    case 'hex':
      return octets(fromHex(value));
    case 'oid':
      return oid(value);
    case 'address':
      return encoded(TAG.address, Uint8Array.from(value.split('.').map(Number)));
  }
}

/** One value as it was read: its tag, its octets, and where in the message they begin. */
export interface Read {
  readonly tag: number;
  readonly content: Uint8Array;
  readonly at: number;
}
/** Reads values one after the other from the octets they are in. */
export class Reader {
  private at = 0;
  private readonly bytes: Uint8Array;
  private readonly offset: number;
  constructor(bytes: Uint8Array, offset = 0) {
    this.bytes = bytes;
    this.offset = offset;
  }
  get done(): boolean {
    return this.at >= this.bytes.length;
  }
  next(expected?: number): Read {
    const tag = this.octet();
    let length = this.octet();
    if (length & 0x80) {
      const count = length & 0x7f;
      if (!count || count > 4) {
        throw new Error('The answer has a length that SNMP does not write.');
      }
      length = 0;
      for (let at = 0; at < count; at++) {
        length = length * 256 + this.octet();
      }
    }
    if (this.at + length > this.bytes.length) {
      throw new Error('The answer ends before it is whole.');
    }
    if (expected !== undefined && tag !== expected) {
      throw new Error('The answer is no message of SNMP.');
    }
    const at = this.at;
    this.at += length;
    return { tag, content: this.bytes.subarray(at, at + length), at: this.offset + at };
  }
  /** what is inside the next value, which holds others */
  inside(expected: number = TAG.sequence): Reader {
    const { content, at } = this.next(expected);
    return new Reader(content, at);
  }
  number(): number {
    return Number(signed(this.next(TAG.integer).content));
  }
  private octet(): number {
    if (this.at >= this.bytes.length) {
      throw new Error('The answer ends before it is whole.');
    }
    return nth(this.bytes, this.at++);
  }
}
const unsigned = (bytes: Uint8Array): bigint => bytes.reduce((sum, byte) => (sum << 8n) | BigInt(byte), 0n);
const signed = (bytes: Uint8Array): bigint => (bytes.length ? BigInt.asIntN(8 * bytes.length, unsigned(bytes)) : 0n);
/** The number of an object in its octets. */
export function oidRead(bytes: Uint8Array): string {
  const parts: number[] = [];
  let part = 0;
  for (const byte of bytes) {
    part = part * 128 + (byte & 0x7f);
    if (!(byte & 0x80)) {
      parts.push(part);
      part = 0;
    }
  }
  const [first = 0, ...others] = parts;
  const top = Math.min(2, Math.floor(first / 40));
  return [top, first - 40 * top, ...others].join('.');
}
/** The text octets are, where they are UTF-8 that a person can read; undefined where they are not. */
export function textRead(bytes: Uint8Array): string | undefined {
  /* some agents end a text as C does, with a 0 */
  const whole = bytes.length > 1 && bytes[bytes.length - 1] === 0 ? bytes.subarray(0, -1) : bytes;
  try {
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(whole);
    /* a control character is what tells octets from a text */
    return /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/.test(text) ? undefined : text;
  } catch {
    return undefined;
  }
}
const NUMBERS: Readonly<Record<number, ValueForm>> = {
  [TAG.counter]: 'counter',
  [TAG.gauge]: 'gauge',
  [TAG.ticks]: 'ticks',
  [TAG.counter64]: 'counter64',
};
/** What a value says, as the tool keeps it. */
export function heldOf(name: string, { tag, content }: Read): Held {
  if (tag === TAG.integer) {
    return { oid: name, type: 'integer', value: String(signed(content)) };
  }
  if (tag in NUMBERS) {
    return { oid: name, type: present(NUMBERS[tag], 'NUMBERS[tag]'), value: String(unsigned(content)) };
  }
  if (tag === TAG.octets) {
    const text = textRead(content);
    return text === undefined
      ? { oid: name, type: 'hex', value: toHex(content) }
      : { oid: name, type: 'text', value: text };
  }
  if (tag === TAG.oid) {
    return { oid: name, type: 'oid', value: oidRead(content) };
  }
  if (tag === TAG.address && content.length === 4) {
    return { oid: name, type: 'address', value: Array.from(content).join('.') };
  }
  if (tag === TAG.none || tag === TAG.noObject || tag === TAG.noInstance || tag === TAG.endOfView) {
    return { oid: name, type: 'none', value: tag === TAG.endOfView ? 'end' : '' };
  }
  return { oid: name, type: 'opaque', value: toHex(content) };
}
