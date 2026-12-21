/* The one shape of every id in Plicea (Peter, 2026-12-16: "change all ids in plicea to be base36 encoded UUIDs, no
   exceptions"): a ShortGuid, as in the other ADP hosts (ShortGuid in the standalone host; "encoding": "base36" in
   DISL 11.5.1), a UUID written as its 128-bit value in lowercase base 36 and left-padded with 0 to 25 characters, the
   smallest width every UUID fits in (36^25 > 2^128). Every tool, the page and the program make their ids here, and
   test/unit/ids.test.ts refuses another way of making one. Files written before keep the ids they hold: they are read
   as they are, and only what is made from now on has this shape. */
import { present } from './present';
export const SHORT_GUID_LENGTH = 25;
export const SHORT_GUID = /^[0-9a-z]{25}$/;
/* whether a text is an id of this shape */
export const isShortGuid = (id: unknown): id is string => typeof id === 'string' && SHORT_GUID.test(id);

const shortGuid = (bytes: Uint8Array): string =>
  bytes
    .reduce((sum, byte) => (sum << 8n) | BigInt(byte), 0n)
    .toString(36)
    .padStart(SHORT_GUID_LENGTH, '0');
/* the ids an operation made the first time it ran, which it makes again each time it runs after (keptIds) */
let replay: { ids: string[]; at: number } | undefined;
/* a new id: a random UUID (version 4) */
export const newShortGuid = (): string => {
  if (replay) {
    const kept = replay.ids[replay.at++];
    if (kept !== undefined) {
      return kept;
    }
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (present(bytes[6], 'bytes[6]') & 15) | 64;
  bytes[8] = (present(bytes[8], 'bytes[8]') & 63) | 128;
  const made = shortGuid(bytes);
  replay?.ids.push(made);
  if (replay) {
    replay.at = replay.ids.length;
  }
  return made;
};
/* An operation that is run more than once, as one that is tried on a table first and then done on it, makes the same
   ids each time: what was made by the first run, in its order. Where ids were made from a counter or a name before, a
   second run made them alike by itself; a random id needs to be kept. */
export function keptIds<A extends unknown[], R>(operation: (...args: A) => R): (...args: A) => R {
  const ids: string[] = [];
  return (...args: A): R => {
    const before = replay;
    replay = { ids, at: 0 };
    try {
      return operation(...args);
    } finally {
      replay = before;
    }
  };
}
/* a new id that is none of those given: what a list that must not hold one twice takes */
export const newShortGuidBeside = (taken: Iterable<string | undefined>): string => {
  const held = new Set(taken);
  let id = newShortGuid();
  while (held.has(id)) {
    id = newShortGuid();
  }
  return id;
};
/* what is named by its place or its name gets a UUID made from that (version 8), so it has the same id on every load,
   as ShortGuid.FromName gives one name one id in the standalone host */
export const shortGuidOf = (name: string): string => {
  const bytes = new Uint8Array(16);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < 4; i++) {
    let hash = 2166136261 ^ Math.imul(i + 1, 0x9e3779b1);
    for (const character of name) {
      hash = Math.imul(hash ^ present(character.codePointAt(0), 'character.codePointAt(0)'), 16777619);
    }
    hash ^= hash >>> 16;
    hash = Math.imul(hash, 0x85ebca6b);
    hash ^= hash >>> 13;
    hash = Math.imul(hash, 0xc2b2ae35);
    hash ^= hash >>> 16;
    view.setUint32(i * 4, hash >>> 0);
  }
  bytes[6] = (present(bytes[6], 'bytes[6]') & 15) | 128;
  bytes[8] = (present(bytes[8], 'bytes[8]') & 63) | 128;
  return shortGuid(bytes);
};

/* An id as it is compared, linked and kept from now on (Peter, 2026-12-16: "make the id mechanism backward compatible,
   when a shorter id is used it is padded"): a ShortGuid as it is; an id of 0-9 and a-z that is shorter, as files held
   before (the 10 of Link, the 12 of a mind map's node), left-padded with 0 to 25, which is the same number in base 36;
   and any other id that was written by hand (decision-to-go, GOAL-1) the ShortGuid made from its text, so that the
   items that held one old id still hold one id. */
const SHORTER = /^[0-9a-z]{1,24}$/;
export const asShortGuid = (id: string): string =>
  SHORT_GUID.test(id) ? id : SHORTER.test(id) ? id.padStart(SHORT_GUID_LENGTH, '0') : shortGuidOf(id);
/* whether two ids name one thing, the old shapes read as above */
export const sameId = (one: string | undefined, other: string | undefined): boolean =>
  one !== undefined && other !== undefined && (one === other || asShortGuid(one) === asShortGuid(other));

/* What a document a tool starts with holds, with each of the names it gives its parts in the place of ids taken by a
   new ShortGuid, the same name by the same one, wherever a value is that name: a starter is written with names to be
   read, and every document made from it gets ids of its own. */
export function withShortGuids<T>(value: T, names: readonly string[]): T {
  const ids = new Map(names.map(name => [name, newShortGuid()]));
  const swap = (one: unknown): unknown =>
    typeof one === 'string'
      ? (ids.get(one) ?? one)
      : Array.isArray(one)
        ? one.map(swap)
        : one && typeof one === 'object'
          ? Object.fromEntries(Object.entries(one).map(([key, inner]) => [key, swap(inner)]))
          : one;
  return swap(value) as T;
}
