/* The keys and values a settings file begins with, and why one cannot be read. */
import { type Node, isMap, isScalar } from 'yaml';
import { keyNow } from '../platform/texts/former-keys';

/* the line of comment a settings file starts with when a program makes it */
export const SHARED_HEADER = '# Shared settings of this folder. Committed with the project.';
export const USER_HEADER = '# Your personal overrides for this folder. Ignored by git, so they stay on this computer.';

/* what a file read as: its settings, with the same as a plain value for the schema of its kind; or why it cannot be
   read */
export type Read<T> = { settings: T; plain: Record<string, unknown> } | { error: string };

/* what makes a file one that cannot be read; the readers of this folder throw it and answer it as an error */
export class Unreadable extends Error {}
export const fail = (why: string): never => {
  throw new Unreadable(why);
};

/* ---- reading ------------------------------------------------------------------------------------------------- */

export const headerOf = (text: string): string[] => {
  const lines: string[] = [];
  for (const line of text.split('\n')) {
    if (!line.startsWith('#')) {
      break;
    }
    lines.push(line.replace(/\r$/, ''));
  }
  return lines;
};

/* the keys that lead to the prototype of an object, through which a file could change what every object holds */
const RESERVED = ['__proto__', 'constructor', 'prototype'];
/* the pairs of a map, in the order they are written; a key that is there twice is in it twice.
   Every key of a file is read here, and is refused where it is one of those: told, and not passed over in silence */
export function pairsOf(node: unknown, what: string): Array<[key: string, value: Node | null]> {
  if (node == null) {
    return [];
  }
  if (!isMap(node)) {
    return fail(`${what} is not a set of keys.`);
  }
  return node.items.map(pair => {
    if (!isScalar(pair.key) || typeof pair.key.value !== 'string') {
      return fail(`${what} has a key that is not a word.`);
    }
    if (RESERVED.includes(pair.key.value)) {
      return fail(`${what} has the key "${pair.key.value}", which JavaScript keeps for itself.`);
    }
    return [keyNow(pair.key.value), pair.value as Node | null];
  });
}
