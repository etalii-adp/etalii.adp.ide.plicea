/* Bytes as a person reads and writes them: as text, in hex and in base64. A service hands a page what it received in
   base64 where it is no text, since what a call answers is JSON. */
import type { Message } from '../document';

const HEX = /^[\da-f]*$/i;
/** The bytes a text in hex says, with whatever spaces, colons and line ends stand between them. */
export function fromHex(text: string): Uint8Array {
  const digits = text.replace(/0x|[\s:,-]/gi, '');
  if (!HEX.test(digits) || digits.length % 2) {
    throw new Error('The message is not in hex: two digits, 0 to 9 and a to f, to a byte.');
  }
  return Uint8Array.from({ length: digits.length / 2 }, (_, at) =>
    Number.parseInt(digits.slice(2 * at, 2 * at + 2), 16),
  );
}
export const toHex = (bytes: Uint8Array, between = ' '): string =>
  Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join(between);
/** The bytes of a text in base64, the kind that addresses hold included. */
export function fromBase64(text: string): Uint8Array {
  let read: string;
  try {
    read = atob(text.replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/'));
  } catch {
    throw new Error('The message is not in base64.');
  }
  return Uint8Array.from(read, letter => letter.charCodeAt(0));
}
/** Bytes as a text in base64. */
export function toBase64(bytes: Uint8Array): string {
  const parts: string[] = [];
  for (let at = 0; at < bytes.length; at += 0x8000) {
    parts.push(String.fromCharCode(...bytes.subarray(at, at + 0x8000)));
  }
  return btoa(parts.join(''));
}
/** The text bytes are, where they are UTF-8 and hold nothing a text does not; undefined where they are none. */
export function asText(bytes: Uint8Array): string | undefined {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    // oxlint-disable-next-line no-control-regex -- a control character is what tells bytes from a text
    return /[\u0000-\u0008\u000e-\u001a\u001c-\u001f]/.test(text) ? undefined : text;
  } catch {
    return undefined;
  }
}
/** What a message sends: the text it is, or the bytes its text says. */
export const bytesOf = (message: Message): string | Uint8Array =>
  message.as === 'hex' ? fromHex(message.value) : message.as === 'base64' ? fromBase64(message.value) : message.value;

/** Bytes as an editor of them shows them: sixteen to a line, in hex and as the letters they are. */
export function dumped(bytes: Uint8Array): string {
  const lines: string[] = [];
  for (let at = 0; at < bytes.length; at += 16) {
    const row = bytes.subarray(at, at + 16);
    const letters = Array.from(row, byte => (byte > 31 && byte < 127 ? String.fromCharCode(byte) : '.')).join('');
    lines.push(`${at.toString(16).padStart(8, '0')}  ${toHex(row).padEnd(47)}  ${letters}`);
  }
  return lines.join('\n');
}
/** A size in words: 312 B, 4.1 KB, 2.3 MB. */
export const sizeSaid = (size: number): string =>
  size < 1000 ? `${size} B` : size < 1e6 ? `${(size / 1000).toFixed(1)} KB` : `${(size / 1e6).toFixed(1)} MB`;
/** A time in words: 82 ms, 1.24 s. */
export const timeSaid = (ms: number): string => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(2)} s`);
