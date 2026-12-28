/* `node:crypto` in the worker of the online version (etalii.adp spec 105, research R2): the hashes with @noble/hashes, random
   bytes from Web Crypto. */
import { Buffer } from 'buffer';
import { hmac } from '@noble/hashes/hmac.js';
import { sha1 } from '@noble/hashes/legacy.js';
import { scrypt as scryptOf } from '@noble/hashes/scrypt.js';
import { sha256, sha512 } from '@noble/hashes/sha2.js';
import { nth } from '../../../platform/present';

const HASHES: Partial<Record<string, typeof sha1 | typeof sha256 | typeof sha512>> = { sha1, sha256, sha512 };
const encoder = new TextEncoder();
const bytesOf = (data: string | Uint8Array): Uint8Array => (typeof data === 'string' ? encoder.encode(data) : data);
const hashOf = (algorithm: string) => {
  const hash = HASHES[algorithm.toLowerCase()];
  if (!hash) {
    throw new Error(`The online version has no hash ${algorithm}.`);
  }
  return hash;
};

interface Hashing {
  update: (data: string | Uint8Array) => Hashing;
  // oxlint-disable-next-line typescript/method-signature-style -- overloaded, which a function type cannot say as plainly
  digest(): Buffer;
  // oxlint-disable-next-line typescript/method-signature-style -- the overload's second form
  digest(encoding: 'hex' | 'base64' | 'base64url'): string;
}
const hashing = (made: { update: (bytes: Uint8Array) => void; digest: () => Uint8Array }): Hashing => {
  const it: Hashing = {
    update(data) {
      made.update(bytesOf(data));
      return it;
    },
    digest: ((encoding?: 'hex' | 'base64' | 'base64url') => {
      const bytes = Buffer.from(made.digest());
      return encoding ? bytes.toString(encoding) : bytes;
    }) as Hashing['digest'],
  };
  return it;
};

export const createHash = (algorithm: string): Hashing => hashing(hashOf(algorithm).create());
export const createHmac = (algorithm: string, key: string | Uint8Array): Hashing =>
  hashing(hmac.create(hashOf(algorithm), bytesOf(key)));

/* Random bytes, from the browser's crypto, as node:crypto gives them. */
export function randomBytes(size: number): Buffer {
  const bytes = new Uint8Array(size);
  globalThis.crypto.getRandomValues(bytes);
  return Buffer.from(bytes);
}
export const randomUUID = (): string => globalThis.crypto.randomUUID();

/* Whether two byte arrays are equal, compared in a time that does not depend on where they differ, as node:crypto
   does. */
export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) {
    throw new RangeError('Input buffers must have the same byte length');
  }
  let differs = 0;
  for (let i = 0; i < a.length; i++) {
    differs |= nth(a, i) ^ nth(b, i);
  }
  return differs === 0;
}

/* Derives a key from a password with scrypt, as node:crypto does, in the browser. */
export function scrypt(
  password: string | Uint8Array,
  salt: string | Uint8Array,
  length: number,
  options: { N: number; r: number; p: number; maxmem?: number },
  done: (error: Error | null, key: Buffer) => void,
): void {
  try {
    const key = scryptOf(bytesOf(password), bytesOf(salt), {
      N: options.N,
      r: options.r,
      p: options.p,
      dkLen: length,
      maxmem: options.maxmem ?? 2 ** 32,
    });
    setTimeout(() => {
      done(null, Buffer.from(key));
    });
  } catch (error) {
    setTimeout(() => {
      done(error as Error, Buffer.alloc(0));
    });
  }
}

// oxlint-disable-next-line import/no-default-export -- a module of Node is imported as one thing too
export default { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual, scrypt };
