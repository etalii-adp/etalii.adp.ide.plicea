/* Reads a settings file that has only plain lines, faster than the reader of YAML. */
import { LineCounter, type Node, Pair, Scalar, YAMLMap, YAMLSeq, isMap, parseDocument } from 'yaml';
import type { KeptSettings } from '../platform/adp-file';
import { type Read, Unreadable, fail, pairsOf } from './pairs-of';
import { scalar } from './settings';
import { nth } from '../platform/present';

/* The settings of a file, as they are kept. */
export function keptSettingsOf(node: Node | null | undefined): KeptSettings {
  const kept = new Map<string, string | boolean | number>();
  for (const [key, value] of pairsOf(node, 'settings')) {
    if (kept.has(key)) {
      fail(`settings has the key "${key}" twice.`);
    }
    const said = scalar(value, `settings, ${key}`);
    if (typeof said !== 'string' && typeof said !== 'boolean' && typeof said !== 'number') {
      fail(`settings, ${key} is not a text, a number or true or false.`);
    }
    kept.set(key, said as string | boolean | number);
  }
  return Object.fromEntries(kept);
}

/* An .adp as Plicea writes it, read without the YAML library: lines of `key: value`, a key whose list follows on lines
   of `  - { key: value, ... }` or `  - value`, flow lists of values, and comments on lines of their own. A level of ten
   thousand elements is one line each, which the library takes a third of a second to read and this a few
   milliseconds. It reads only what is plainly one of those, to the same nodes the library makes; anything else, a
   value it is not sure how YAML takes included, is read by the library (quickRootOf answers undefined). */
const QUICK_KEY = /^[A-Za-z][A-Za-z0-9_]*$/;
/* a word YAML takes as a text in any place, unless it is one of the words below or reads as a number of YAML's core
   schema: nothing in it YAML reads as a sign */
const QUICK_PLAIN = /^[A-Za-z0-9_][A-Za-z0-9_./@+-]*(?: [A-Za-z0-9_./@+-]+)*$/;
const QUICK_WORDS = new Set(['null', 'Null', 'NULL', 'true', 'True', 'TRUE', 'false', 'False', 'FALSE']);
const CORE_NUMBER =
  /^(?:[-+]?[0-9]+|0o[0-7]+|0x[0-9a-fA-F]+|[-+]?(?:\.[0-9]+|[0-9]+(?:\.[0-9]*)?)(?:[eE][-+]?[0-9]+)?)$/;
const QUICK_INTEGER = /^-?(?:0|[1-9][0-9]*)$/;
const QUICK_DECIMAL = /^-?(?:0|[1-9][0-9]*)\.[0-9]+$/;
function quickValue(said: string, at: number): Scalar | undefined {
  let value: string | number | boolean;
  if (said.length >= 2 && said.startsWith('"') && said.endsWith('"')) {
    value = said.slice(1, -1);
    if (/["\\]/.test(value)) {
      return undefined;
    }
  } else if (said.length >= 2 && said.startsWith("'") && said.endsWith("'")) {
    value = said.slice(1, -1);
    if (value.includes("'")) {
      return undefined;
    }
  } else if (said === 'true' || said === 'false') {
    value = said === 'true';
  } else if (QUICK_INTEGER.test(said) || QUICK_DECIMAL.test(said)) {
    value = Number(said);
  } else if (QUICK_PLAIN.test(said) && !QUICK_WORDS.has(said) && !CORE_NUMBER.test(said)) {
    value = said;
  } else {
    return undefined;
  }
  const scalar = new Scalar(value);
  scalar.range = [at, at + said.length, at + said.length];
  return scalar;
}
/* the parts of a flow collection between commas, each with where it starts; a quoted part may hold a comma */
function quickParts(inner: string, at: number): Array<{ said: string; at: number }> | undefined {
  const parts: Array<{ said: string; at: number }> = [];
  let start = 0;
  let quote = '';
  for (let index = 0; index <= inner.length; index++) {
    const char = inner[index];
    if (quote) {
      if (char === quote) {
        quote = '';
      } else if (char === undefined) {
        return undefined;
      }
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
    } else if (char === undefined || char === ',') {
      const raw = inner.slice(start, index);
      const said = raw.trim();
      if (!said) {
        return undefined;
      }
      parts.push({ said, at: at + start + raw.indexOf(said) });
      start = index + 1;
    } else if ('{}[]#&*!|>%`'.includes(char)) {
      return undefined;
    }
  }
  return parts;
}
function quickNode(said: string, at: number): Node | undefined {
  if (said.startsWith('{') && said.endsWith('}')) {
    const map = new YAMLMap();
    map.flow = true;
    map.range = [at, at + said.length, at + said.length];
    const inner = said.slice(1, -1);
    if (!inner.trim()) {
      return undefined;
    }
    for (const part of quickParts(inner, at + 1) ?? [undefined]) {
      if (!part) {
        return undefined;
      }
      const colon = part.said.indexOf(': ');
      if (colon < 0) {
        return undefined;
      }
      const key = part.said.slice(0, colon);
      const rest = part.said.slice(colon + 2);
      const value = quickValue(rest.trim(), part.at + colon + 2 + rest.indexOf(rest.trim()));
      if (!QUICK_KEY.test(key) || !value) {
        return undefined;
      }
      map.items.push(new Pair(new Scalar(key), value));
    }
    return map;
  }
  if (said.startsWith('[') && said.endsWith(']')) {
    const list = new YAMLSeq();
    list.flow = true;
    list.range = [at, at + said.length, at + said.length];
    const inner = said.slice(1, -1);
    if (!inner.trim()) {
      return list;
    }
    for (const part of quickParts(inner, at + 1) ?? [undefined]) {
      const value = part && quickValue(part.said, part.at);
      if (!value) {
        return undefined;
      }
      list.items.push(value);
    }
    return list;
  }
  return quickValue(said, at);
}
/* The root of a settings file read quickly, line by line, where it is in the shape Plicea writes; nothing where it
   is not. */
export function quickRootOf(source: string, lines: LineCounter): Node | undefined {
  const root = new YAMLMap();
  const starts: number[] = [];
  let list: YAMLSeq | undefined;
  let at = 0;
  while (at < source.length) {
    const end = source.indexOf('\n', at);
    const next = end < 0 ? source.length : end + 1;
    starts.push(at);
    const line = source.slice(at, end < 0 ? source.length : end).replace(/\r$/, '');
    if (line.startsWith('  - ')) {
      const item = list && quickNode(line.slice(4).trimEnd(), at + 4);
      if (!item || !list || line.slice(4) !== line.slice(4).trimStart()) {
        return undefined;
      }
      list.items.push(item);
    } else if (line.startsWith('#') || !line.trim()) {
      if (line.trim() && list) {
        return undefined;
      }
    } else {
      if (list && !list.items.length) {
        return undefined;
      }
      list = undefined;
      const colon = line.indexOf(':');
      const key = line.slice(0, colon);
      if (colon < 0 || !QUICK_KEY.test(key)) {
        return undefined;
      }
      const rest = line.slice(colon + 1);
      if (!rest.trim()) {
        list = new YAMLSeq();
        list.range = [at, at, at];
        root.items.push(new Pair(new Scalar(key), list));
      } else {
        if (!rest.startsWith(' ')) {
          return undefined;
        }
        const said = rest.trim();
        const value = quickNode(said, at + colon + 1 + rest.indexOf(said));
        if (!value || isMap(value)) {
          return undefined;
        }
        root.items.push(new Pair(new Scalar(key), value));
      }
    }
    at = next;
  }
  if ((list && !list.items.length) || !root.items.length) {
    return undefined;
  }
  for (const start of starts) {
    lines.addNewLine(start);
  }
  return root;
}

/* the root of a file's text, or why it is not YAML; lines is told where the lines of the text start */
function rootOf(source: string, lines: LineCounter): Node | null {
  const quick = quickRootOf(source, lines);
  if (quick) {
    return quick;
  }
  const document = parseDocument(source, { uniqueKeys: false, schema: 'core', version: '1.2', lineCounter: lines });
  if (document.errors.length) {
    fail(`It is not YAML: ${nth(document.errors, 0).message.split('\n')[0]}`);
  }
  return document.contents;
}
export const reading = <T>(read: () => { settings: T; plain: Record<string, unknown> }): Read<T> => {
  try {
    return read();
  } catch (error) {
    if (error instanceof Unreadable) {
      return { error: error.message };
    }
    throw error;
  }
};

/* the keys that hold a list of lines, which a merge can leave twice; every other key is there once */
const LISTS = ['children', 'canvas', 'sections'];
/* the keys that are one line each and that a merge which keeps both sides can leave twice (spec 101, the folder
   contract, section 8): the same twice is one, and two that differ are an error that names both */
const ONE_LINE: Record<string, string> = { account: 'The account is', settings: 'The settings are' };
export const SHARED = [
  'id',
  'name',
  'kind',
  'icon',
  'colour',
  'view',
  'showAllFiles',
  'accepts',
  'tools',
  'link',
  'from',
  'components',
  'account',
  'settings',
] as const;
/* the keys of a file's text, the lists it holds, and the line of the file something of it is on */
export const split = (
  source: string,
): { keys: Array<[string, Node | null]>; lists: Array<[string, Node | null]>; lineOf: (node: Node) => number } => {
  const lines = new LineCounter();
  const lineOf = (node: Node | null): number => lines.linePos(node?.range?.[0] ?? 0).line;
  const first = new Map<string, Node | null>();
  const pairs = pairsOf(rootOf(source, lines), 'The file').filter(([key, value]) => {
    if (!Object.hasOwn(ONE_LINE, key)) {
      return true;
    }
    if (!first.has(key)) {
      first.set(key, value);
      return true;
    }
    const earlier = first.get(key) ?? null;
    if (JSON.stringify(earlier?.toJSON()) !== JSON.stringify(value?.toJSON())) {
      fail(
        `${ONE_LINE[key]} there twice and differ${key === 'account' ? 's' : ''}, on lines ${lineOf(earlier)} and ${lineOf(value)}; take one of them out.`,
      );
    }
    return false;
  });
  return {
    keys: pairs.filter(([key]) => !LISTS.includes(key)),
    lists: pairs.filter(([key]) => LISTS.includes(key)),
    lineOf: node => lines.linePos(node.range?.[0] ?? 0).line,
  };
};
