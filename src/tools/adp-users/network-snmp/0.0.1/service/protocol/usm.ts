/* The security of SNMPv3 (RFC 3414, RFC 3826, RFC 7860): a password is made into a key of one device by its engine's id,
   a message is signed with it, and what it says is hidden with another. The hashes and the ciphers are those of the
   Node.js the program runs on, asked for only where a device speaks SNMPv3: the online version of Plicea has no Node.js,
   and reaches no device either. */
import type { Auth, Privacy } from '../../document';
import { joined } from './ber';
import { nth } from '../../../../../../core/platform/present';

interface Hash {
  readonly update: (data: Uint8Array) => Hash;
  readonly digest: () => Uint8Array;
}
interface Cipher {
  readonly update: (data: Uint8Array) => Uint8Array;
  readonly final: () => Uint8Array;
  readonly setAutoPadding: (pads: boolean) => unknown;
}
/** What is used of Node.js' own module of hashes and ciphers. */
export interface Crypto {
  readonly createHash: (name: string) => Hash;
  readonly createHmac: (name: string, key: Uint8Array) => Hash;
  readonly createCipheriv: (name: string, key: Uint8Array, start: Uint8Array) => Cipher;
  readonly createDecipheriv: (name: string, key: Uint8Array, start: Uint8Array) => Cipher;
  readonly randomBytes: (size: number) => Uint8Array;
}
/* named apart from its import, so that nothing that bundles the tool for a browser looks for it there */
const MODULE = ['node', 'crypto'].join(':');
export const cryptoOfNode = async (): Promise<Crypto> => (await import(MODULE)) as Crypto;
interface Digest {
  readonly name: string;
  /** how many octets of the signature are sent */
  readonly sent: number;
}
const DIGESTS: Readonly<Record<Auth, Digest>> = {
  md5: { name: 'md5', sent: 12 },
  sha: { name: 'sha1', sent: 12 },
  sha224: { name: 'sha224', sent: 16 },
  sha256: { name: 'sha256', sent: 24 },
  sha384: { name: 'sha384', sent: 32 },
  sha512: { name: 'sha512', sent: 48 },
};
export const LEAST_PASSWORD = 8;
const MEGABYTE = 1_048_576;

/** The key of a password for one engine: the digest of a megabyte of the password said again and again, and that again
    with the id of the engine. */
export function keyOf(crypto: Crypto, auth: Auth, password: string, engine: Uint8Array): Uint8Array {
  const bytes = new TextEncoder().encode(password);
  if (bytes.length < LEAST_PASSWORD) {
    throw new Error(`A password of SNMPv3 has at least ${LEAST_PASSWORD} characters.`);
  }
  const { name } = DIGESTS[auth];
  const whole = new Uint8Array(MEGABYTE);
  for (let at = 0; at < MEGABYTE; at += bytes.length) {
    whole.set(bytes.subarray(0, Math.min(bytes.length, MEGABYTE - at)), at);
  }
  const first = crypto.createHash(name).update(whole).digest();
  return crypto.createHash(name).update(first).update(engine).update(first).digest();
}
export const signatureSize = (auth: Auth): number => DIGESTS[auth].sent;
export const signed = (crypto: Crypto, auth: Auth, key: Uint8Array, message: Uint8Array): Uint8Array =>
  crypto.createHmac(DIGESTS[auth].name, key).update(message).digest().subarray(0, DIGESTS[auth].sent);

const fourOf = (number: number): Uint8Array => {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, number);
  return bytes;
};
/* what a message is hidden with: its key and where it starts, of the engine's times or of the key itself */
function cipherOf(
  privacy: Privacy,
  key: Uint8Array,
  salt: Uint8Array,
  times: { readonly boots: number; readonly time: number },
): { name: string; key: Uint8Array; start: Uint8Array } {
  if (privacy === 'aes') {
    return {
      name: 'aes-128-cfb',
      key: key.subarray(0, 16),
      start: joined(fourOf(times.boots), fourOf(times.time), salt),
    };
  }
  /* DES as three times DES with one key, since the DES of today's OpenSSL is switched off */
  const des = key.subarray(0, 8);
  return {
    name: 'des-ede3-cbc',
    key: joined(des, des, des),
    start: Uint8Array.from(salt, (byte, at) => byte ^ nth(key, 8 + at)),
  };
}
type Times = Parameters<typeof cipherOf>[3];
/** What is said, encrypted for a device. */
export function hidden(
  crypto: Crypto,
  privacy: Privacy,
  key: Uint8Array,
  plain: Uint8Array,
  times: Times,
): { data: Uint8Array; salt: Uint8Array } {
  const salt = new Uint8Array(crypto.randomBytes(8));
  const by = cipherOf(privacy, key, salt, times);
  const cipher = crypto.createCipheriv(by.name, by.key, by.start);
  cipher.setAutoPadding(false);
  /* DES takes eight octets at a time, and what is hidden says its own length */
  const whole = privacy === 'des' ? joined(plain, new Uint8Array((8 - (plain.length % 8)) % 8)) : plain;
  return { data: joined(cipher.update(whole), cipher.final()), salt };
}
/** What a device said, decrypted. */
export function shown(
  crypto: Crypto,
  privacy: Privacy,
  key: Uint8Array,
  data: Uint8Array,
  salt: Uint8Array,
  times: Times,
): Uint8Array {
  if (salt.length !== 8 || (privacy === 'des' && data.length % 8)) {
    throw new Error('The answer is not hidden as this user hides it.');
  }
  const by = cipherOf(privacy, key, salt, times);
  const cipher = crypto.createDecipheriv(by.name, by.key, by.start);
  cipher.setAutoPadding(false);
  return joined(cipher.update(data), cipher.final());
}
