/* The settings of a folder as its files hold them (project-format.md, sections 3 to 7, and 12.2 for what a web page
   keeps there): the shared `.adp` and a person's own `.user.adp`, read from their text and written back. A file that is read and written with nothing changed is the
   same text, and a change rewrites only the lines it is about.

   Everything a level lists is one line: a child, a place on the canvas, an arrow, a note, a section of a web page. Git
   merges an `.adp` by
   keeping the lines of both sides, and a line that is whole by itself stays readable wherever such a merge puts it.
   Nothing here reads a disk. */
import { isMap, isScalar, isSeq, LineCounter, Pair, parseDocument, Scalar, YAMLMap, YAMLSeq, type Node } from 'yaml';
import { shortGuidOf } from '../storage/ids';
import { isAdpDocument } from '../storage/rules';
import { iconColours } from '../symbols';
import { typeNow } from '../platform/formerly';
import { entryKeysOf, entryValueFault, kindKnown } from './entry-keys';
import { present } from '../platform/present';

export interface Place {
  x: number;
  y: number;
}
export interface Box extends Place {
  width: number;
  height: number;
}
/* an element of a level: a folder with an .adp of its own, one file whose name, kind, icon and the colour of its icon
   are kept here, or one file that is an .adp of its own and holds them itself */
export interface Entry {
  id: string;
  folder?: string;
  file?: string;
  name?: string;
  kind?: string;
  icon?: string;
  colour?: string;
  /* the tools added to a file element, as the .NET XUnit Tests to a project file: their types without a version */
  tools?: string[];
  /* the keys its kind lets the entry of a file carry beside these (entry-keys.ts), as the version of NVG a NATO
     Vector Graphics file is read as; written after these, in the order its kind lists them */
  keys?: Record<string, string>;
}
/* where an element of the level is on its canvas, by the element's id */
export interface PlaceLine extends Place {
  place: string;
}
/* an arrow on the canvas, from one element of the level to another */
export interface FlowLine {
  from: string;
  to: string;
}
/* a note on the canvas, by its own id: who added it and when, its colour, its box, and its text as Markdown. A note of
   an element (of) is that element shown as a note in the place of its card: its text is the element's own file, and
   the line keeps none (text is empty then). */
export interface NoteLine {
  note: string;
  of?: string;
  by: string;
  at: string;
  colour: string;
  box: Box;
  text: string;
}
export type CanvasLine = PlaceLine | FlowLine | NoteLine;
export const isPlace = (line: CanvasLine): line is PlaceLine => 'place' in line;
export const isFlow = (line: CanvasLine): line is FlowLine => 'from' in line;
export const isNote = (line: CanvasLine): line is NoteLine => 'note' in line;

/* What is known of a section of a web page beside its HTML, by the id of the section's element in page.html
   (project-format.md, section 12.2). */
export interface SectionLine {
  id: string;
  name: string;
  type?: SectionType;
  /* the id of the item of the project the section is, where its component is one of the project's own */
  component?: string;
  binding?: string;
  refresh?: string;
  /* the section needs a binding and has none */
  unbound?: true;
}
export const SECTION_TYPES = [
  'nav',
  'hero',
  'cards',
  'map',
  'chart',
  'form',
  'table',
  'footer',
  'title',
  'drop',
] as const;
export type SectionType = (typeof SECTION_TYPES)[number];

/* where a link leads: a repository ("." for the one the project is in), a branch or tag, and a root folder in it */
export interface KeptLink {
  repository: string;
  ref?: string;
  root?: string;
}
export type View = 'logical' | 'files';
/* The account of a user, in the user's .adp of a data folder (spec 101, the folder contract, section 3): what the
   user signs in with, whether the user may, and when the account was made. Nothing that authenticates is here. */
export const ACCOUNT_STATES = ['active', 'locked'] as const;
export type AccountState = (typeof ACCOUNT_STATES)[number];
export interface AccountLine {
  email: string;
  state: AccountState;
  created: string;
}
/* a user's settings that belong to no project, by the names the Identity service has for them */
export type KeptSettings = Record<string, string | boolean | number>;
/* the line of comment a settings file starts with when a program makes it */
export const SHARED_HEADER = '# Shared settings of this folder. Committed with the project.';
export const USER_HEADER = '# Your personal overrides for this folder. Ignored by git, so they stay on this computer.';

export interface Settings {
  /* the lines of comment before the first key, each with its # */
  header: string[];
  id: string;
  name: string;
  kind: string;
  icon?: string;
  /* the colour its icon is drawn in, where that is not the colour of its kind */
  colour?: string;
  view?: View;
  showAllFiles?: boolean;
  accepts?: string[];
  /* the tools added to it, as the .NET XUnit Tests to a folder of tests: their types without a version */
  tools?: string[];
  link?: KeptLink;
  children: Entry[];
  /* what is on the canvas, in the order it was put there */
  canvas: CanvasLine[];
  /* of a web page alone: where its components come from, the components that can be added to it, and what is known
     of its sections */
  from?: string;
  components?: string[];
  sections?: SectionLine[];
  /* of a user of a data folder alone: the account, and the settings that belong to no project */
  account?: AccountLine;
  settings?: KeptSettings;
}
export interface UserSettings {
  header: string[];
  view?: View;
  showAllFiles?: boolean;
  /* the places a person gave the elements for themselves */
  canvas: PlaceLine[];
}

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

/* A key that comes from a file is never one of the three that lead to the prototype of an object, through which a file
   could change what every object holds. Each write by a key refuses them right before it, spelled out there, as Aikido
   does not see a check in a function of its own (js_prototype_pollution_recursive_func_call; Peter, 2026-12-23). */
const reserved = (what: string, key: string): never =>
  fail(`${what} has the key "${key}", which JavaScript keeps for itself.`);

/* the pairs of a map, in the order they are written; a key that is there twice is in it twice */
export function pairsOf(node: unknown, what: string): Array<[key: string, value: Node | null]> {
  if (node == null) {
    return [];
  }
  if (!isMap(node)) {
    return fail(`${what} is not a set of keys.`);
  }
  return (node as YAMLMap).items.map(pair => {
    if (!isScalar(pair.key) || typeof pair.key.value !== 'string') {
      return fail(`${what} has a key that is not a word.`);
    }
    return [pair.key.value, pair.value as Node | null];
  });
}
/* the keys of a map that may each be there once */
export function once(
  pairs: Array<[string, Node | null]>,
  what: string,
  known: readonly string[],
): Map<string, Node | null> {
  const found = new Map<string, Node | null>();
  for (const [key, value] of pairs) {
    if (!known.includes(key)) {
      fail(`${what} has the key "${key}", which its form does not know.`);
    }
    if (found.has(key)) {
      fail(`${what} has the key "${key}" twice.`);
    }
    found.set(key, value);
  }
  return found;
}
export const scalar = (node: Node | null | undefined, what: string): unknown =>
  node == null ? fail(`${what} is empty.`) : isScalar(node) ? node.value : fail(`${what} is not a single value.`);
export const text = (node: Node | null | undefined, what: string): string => {
  const value = scalar(node, what);
  return typeof value === 'string' ? value : fail(`${what} is not a text.`);
};
export const number = (node: Node | null | undefined, what: string): number => {
  const value = scalar(node, what);
  return typeof value === 'number' && Number.isFinite(value) ? value : fail(`${what} is not a number.`);
};
export const flag = (node: Node | null | undefined, what: string): boolean => {
  const value = scalar(node, what);
  return typeof value === 'boolean' ? value : fail(`${what} is not true or false.`);
};
const view = (node: Node | null | undefined, what: string): View => {
  const value = text(node, what);
  return value === 'logical' || value === 'files' ? value : fail(`${what} is neither logical nor files.`);
};
export const list = (node: Node | null | undefined, what: string): Node[] =>
  node == null ? [] : isSeq(node) ? (node.items as Node[]) : fail(`${what} is not a list.`);
/* the colour of an icon: one of the eight an icon is drawn in */
export const iconColour = (node: Node | null | undefined, what: string): string => {
  const value = text(node, what);
  return iconColours().includes(value)
    ? value
    : fail(`${what} is "${value}", and is one of ${iconColours().join(', ')}.`);
};

/* the tools added to an element: types of tools without a version, each once */
const TOOL_TYPE = /^[a-z]+\/[a-z0-9]+(-[a-z0-9]+)*$/;
function toolsOf(node: Node | null | undefined, what: string): string[] {
  const tools = list(node, what).map((item, at) => text(item, `${what}, ${at + 1}`));
  for (const tool of tools) {
    if (!TOOL_TYPE.test(tool)) {
      fail(`${what} names "${tool}", which is no tool: a tool is named as adp/its-folder.`);
    }
  }
  return [...new Set(tools)];
}
const ENTRY = ['id', 'folder', 'file', 'name', 'kind', 'icon', 'colour', 'tools'] as const;
function entryOf(keys: Array<[string, Node | null]>, what: string): Entry {
  /* the keys of its kind are known by the kind it names, and only a file's entry names one */
  const kind = keys.find(([key]) => key === 'kind')?.[1];
  const named = isScalar(kind) && typeof kind.value === 'string' ? kind.value : undefined;
  const own = entryKeysOf(named);
  /* the keys of a kind no tool here knows are its tool's to judge: they are kept as they are, and written back so,
     and the entry is an item of a kind nobody knows (level.ts, kindError) in a file that still reads */
  const kept = kindKnown(named)
    ? []
    : keys.map(([key]) => key).filter(key => !(ENTRY as readonly string[]).includes(key));
  const found = once(keys, what, [...ENTRY, ...own.map(one => one.key), ...kept]);
  const entry: Entry = { id: text(found.get('id'), `${what}, id`) };
  for (const key of ['folder', 'file', 'name', 'kind', 'icon'] as const) {
    if (found.has(key)) {
      if (['__proto__', 'constructor', 'prototype'].includes(key)) {
        reserved(what, key);
      }
      entry[key] = text(found.get(key), `${what}, ${key}`);
    }
  }
  /* a kind named as it was called before is read as it is called now, and written so (ToolKind.formerly) */
  if (entry.kind) {
    entry.kind = typeNow(entry.kind);
  }
  if (found.has('colour')) {
    entry.colour = iconColour(found.get('colour'), `${what}, colour`);
  }
  if (found.has('tools')) {
    entry.tools = toolsOf(found.get('tools'), `${what}, tools`);
  }
  for (const { key, schema } of own) {
    if (!found.has(key)) {
      continue;
    }
    const value = text(found.get(key), `${what}, ${key}`);
    const fault = entryValueFault(schema, value);
    if (fault) {
      fail(`${what}, ${key} ${fault}.`);
    }
    if (['__proto__', 'constructor', 'prototype'].includes(key)) {
      reserved(what, key);
    }
    (entry.keys ??= {})[key] = value;
  }
  for (const key of kept) {
    if (['__proto__', 'constructor', 'prototype'].includes(key)) {
      reserved(what, key);
    }
    (entry.keys ??= {})[key] = text(found.get(key), `${what}, ${key}`);
  }
  if (!!entry.folder === !!entry.file) {
    fail(`${what} names neither one folder nor one file.`);
  }
  if (entry.folder && (entry.name || entry.kind || entry.icon || entry.colour || entry.tools)) {
    fail(`${what} is a folder: its name, kind, icon, colour and tools are in the folder's own .adp.`);
  }
  if (entry.file && isAdpDocument(entry.file) && !entry.name && !entry.kind) {
    if (entry.icon) {
      fail(`${what} is an .adp of its own: its icon is in that file.`);
    }
    if (entry.colour) {
      fail(`${what} is an .adp of its own: its colour is in that file.`);
    }
    if (entry.tools) {
      fail(`${what} is an .adp of its own: its tools are in that file.`);
    }
  } else if (entry.file && (!entry.name || !entry.kind)) {
    fail(`${what} is a file and lacks its name or its kind.`);
  }
  return entry;
}
function placeOf(keys: Array<[string, Node | null]>, what: string): PlaceLine {
  const found = once(keys, what, ['place', 'x', 'y']);
  return {
    place: text(found.get('place'), `${what}, place`),
    x: number(found.get('x'), `${what}, x`),
    y: number(found.get('y'), `${what}, y`),
  };
}
function flowOf(keys: Array<[string, Node | null]>, what: string): FlowLine {
  const found = once(keys, what, ['from', 'to']);
  return { from: text(found.get('from'), `${what}, from`), to: text(found.get('to'), `${what}, to`) };
}
function noteOf(keys: Array<[string, Node | null]>, what: string): NoteLine {
  const found = once(keys, what, ['note', 'of', 'by', 'at', 'colour', 'box', 'text']);
  const box = once(pairsOf(found.get('box'), `${what}, box`), `${what}, box`, ['x', 'y', 'width', 'height']);
  const of = found.has('of') ? text(found.get('of'), `${what}, of`) : undefined;
  if (of !== undefined && found.has('text')) {
    fail(`${what} shows the element ${of} as a note: its text is in that element's file, not here.`);
  }
  return {
    note: text(found.get('note'), `${what}, note`),
    ...(of !== undefined ? { of } : {}),
    by: text(found.get('by'), `${what}, by`),
    at: text(found.get('at'), `${what}, at`),
    colour: text(found.get('colour'), `${what}, colour`),
    box: {
      x: number(box.get('x'), `${what}, box.x`),
      y: number(box.get('y'), `${what}, box.y`),
      width: number(box.get('width'), `${what}, box.width`),
      height: number(box.get('height'), `${what}, box.height`),
    },
    text: of !== undefined ? '' : text(found.get('text'), `${what}, text`),
  };
}
const SECTION = ['id', 'name', 'type', 'component', 'binding', 'refresh', 'unbound'] as const;
function sectionOf(keys: Array<[string, Node | null]>, what: string): SectionLine {
  const found = once(keys, what, SECTION);
  const section: SectionLine = {
    id: text(found.get('id'), `${what}, id`),
    name: text(found.get('name'), `${what}, name`),
  };
  if (found.has('type')) {
    const type = text(found.get('type'), `${what}, type`);
    if (!(SECTION_TYPES as readonly string[]).includes(type)) {
      fail(`${what}, type is none of ${SECTION_TYPES.slice(0, -1).join(', ')} and ${SECTION_TYPES.at(-1)}.`);
    }
    section.type = type as SectionType;
  }
  for (const key of ['component', 'binding', 'refresh'] as const) {
    if (found.has(key)) {
      if (['__proto__', 'constructor', 'prototype'].includes(key)) {
        reserved(what, key);
      }
      section[key] = text(found.get(key), `${what}, ${key}`);
    }
  }
  if (found.has('unbound') && flag(found.get('unbound'), `${what}, unbound`)) {
    section.unbound = true;
  }
  return section;
}
const same = (a: object, b: object): boolean => JSON.stringify(a) === JSON.stringify(b);

/* What the lists of a file hold. A merge that keeps both sides can leave a list twice, a line under the other list, and
   a line twice, so a line is read by what it holds and not by where it stands:
   - the same line twice is one;
   - a place of one element given twice is the last one, where the first was;
   - a note given twice with another text or box is two notes, the later one under an id made from what it holds;
   - two different entries of one element are an error: nothing here can tell which one is meant;
   - two different lines of one section of a web page are an error too, named by the lines of the file they are on. */
function linesOf(
  lists: Array<[string, Node | null]>,
  user: boolean,
  lineOf: (node: Node) => number,
): { children: Entry[]; canvas: CanvasLine[]; sections: SectionLine[] } {
  const children: Entry[] = [];
  const sections: SectionLine[] = [];
  /* the sections by their ids, each with the line it is on */
  const named = new Map<string, { section: SectionLine; line: number }>();
  /* the elements by their ids: a level may hold thousands, and each is looked up once */
  const entered = new Map<string, Entry>();
  const canvas: CanvasLine[] = [];
  let at = 0;
  for (const [key, value] of lists) {
    for (const item of list(value, key)) {
      const what = `Line ${++at} of what the file lists`;
      const keys = pairsOf(item, what);
      const has = (name: string): boolean => keys.some(([found]) => found === name);
      if (has('place')) {
        const line = placeOf(keys, what);
        const earlier = canvas.findIndex(other => isPlace(other) && other.place === line.place);
        if (earlier < 0) {
          canvas.push(line);
        } else {
          if (['__proto__', 'constructor', 'prototype'].includes(line.place)) {
            fail(`${what} is the place of "${line.place}", a name that JavaScript keeps for itself.`);
          }
          canvas[earlier] = line;
        }
      } else if (user) {
        fail(`${what} is not the place of an element, and a .user.adp lists nothing else.`);
      } else if (has('folder') || has('file')) {
        const entry = entryOf(keys, what);
        const earlier = entered.get(entry.id);
        if (!earlier) {
          entered.set(entry.id, entry);
          children.push(entry);
        } else if (!same(earlier, entry)) {
          fail(
            `The element ${entry.id} is entered twice, as ${earlier.folder ?? earlier.file} and as ${entry.folder ?? entry.file}.`,
          );
        }
      } else if (has('from')) {
        const line = flowOf(keys, what);
        if (!canvas.some(other => isFlow(other) && same(other, line))) {
          canvas.push(line);
        }
      } else if (has('note')) {
        const line = noteOf(keys, what);
        const twins = canvas.filter(other => isNote(other) && other.note === line.note);
        if (twins.some(other => same(other, line))) {
          continue;
        }
        const kept = twins.length ? { ...line, note: shortGuidOf(JSON.stringify(line)) } : line;
        if (!canvas.some(other => isNote(other) && other.note === kept.note)) {
          canvas.push(kept);
        }
      } else if (has('id') && has('name')) {
        const line = lineOf(item);
        const section = sectionOf(keys, `Line ${line}`);
        const earlier = named.get(section.id);
        if (!earlier) {
          named.set(section.id, { section, line });
          sections.push(section);
        } else if (!same(earlier.section, section)) {
          fail(
            `The section "${section.id}" is there twice, on lines ${earlier.line} and ${line}; take one of them out.`,
          );
        }
      } else {
        fail(`${what} is neither an element nor something on the canvas.`);
      }
    }
  }
  return { children, canvas, sections };
}

function linkOf(node: Node | null | undefined): KeptLink {
  const keys = once(pairsOf(node, 'link'), 'link', ['repository', 'ref', 'root']);
  const link: KeptLink = { repository: text(keys.get('repository'), 'link.repository') };
  if (keys.has('ref')) {
    link.ref = text(keys.get('ref'), 'link.ref');
  }
  if (keys.has('root')) {
    link.root = text(keys.get('root'), 'link.root');
  }
  return link;
}

function accountOf(node: Node | null | undefined): AccountLine {
  const keys = once(pairsOf(node, 'account'), 'account', ['email', 'state', 'created']);
  const part = (key: string): string => {
    try {
      return text(keys.get(key), key);
    } catch (error) {
      if (error instanceof Unreadable) {
        fail(`The account of this user is not complete: ${error.message}`);
      }
      throw error;
    }
  };
  const [email, state, created] = [part('email'), part('state'), part('created')];
  if (!(ACCOUNT_STATES as readonly string[]).includes(state)) {
    fail(`${state} is no state of an account.`);
  }
  return { email, state: state as AccountState, created };
}
function keptSettingsOf(node: Node | null | undefined): KeptSettings {
  const kept: KeptSettings = {};
  for (const [key, value] of pairsOf(node, 'settings')) {
    if (Object.hasOwn(kept, key)) {
      fail(`settings has the key "${key}" twice.`);
    }
    const said = scalar(value, `settings, ${key}`);
    if (typeof said !== 'string' && typeof said !== 'boolean' && typeof said !== 'number') {
      fail(`settings, ${key} is not a text, a number or true or false.`);
    }
    if (['__proto__', 'constructor', 'prototype'].includes(key)) {
      reserved('settings', key);
    }
    kept[key] = said as string | boolean | number;
  }
  return kept;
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
    fail(`It is not YAML: ${document.errors[0].message.split('\n')[0]}`);
  }
  return document.contents as Node | null;
}
const reading = <T>(read: () => { settings: T; plain: Record<string, unknown> }): Read<T> => {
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
const SHARED = [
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
const split = (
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

/* what an .adp holds, from its text */
export const readSettings = (source: string): Read<Settings> =>
  reading(() => {
    const { keys: pairs, lists, lineOf } = split(source);
    const keys = once(pairs, 'The file', SHARED);
    const { children, canvas, sections } = linesOf(lists, false, lineOf);
    const settings: Settings = {
      header: headerOf(source),
      id: text(keys.get('id'), 'id'),
      name: text(keys.get('name'), 'name'),
      kind: typeNow(text(keys.get('kind'), 'kind')),
      children,
      canvas,
    };
    if (keys.has('icon')) {
      settings.icon = text(keys.get('icon'), 'icon');
    }
    if (keys.has('colour')) {
      settings.colour = iconColour(keys.get('colour'), 'colour');
    }
    if (keys.has('view')) {
      settings.view = view(keys.get('view'), 'view');
    }
    if (keys.has('showAllFiles')) {
      settings.showAllFiles = flag(keys.get('showAllFiles'), 'showAllFiles');
    }
    if (keys.has('accepts')) {
      settings.accepts = list(keys.get('accepts'), 'accepts').map((item, at) =>
        typeNow(text(item, `accepts, ${at + 1}`)),
      );
    }
    if (keys.has('tools')) {
      settings.tools = toolsOf(keys.get('tools'), 'tools');
    }
    if (keys.has('link')) {
      settings.link = linkOf(keys.get('link'));
    }
    if (keys.has('from')) {
      settings.from = text(keys.get('from'), 'from');
    }
    if (keys.has('components')) {
      settings.components = list(keys.get('components'), 'components').map((item, at) =>
        text(item, `components, ${at + 1}`),
      );
    }
    if (sections.length) {
      settings.sections = sections;
    }
    if (keys.has('account')) {
      settings.account = accountOf(keys.get('account'));
    }
    if (keys.has('settings')) {
      settings.settings = keptSettingsOf(keys.get('settings'));
    }
    return { settings, plain: plainOf(settings) };
  });

/* what a .user.adp holds, from its text; a file with nothing in it holds nothing */
export const readUserSettings = (source: string): Read<UserSettings> =>
  reading(() => {
    const { keys: pairs, lists, lineOf } = split(source);
    const keys = once(pairs, 'The file', ['view', 'showAllFiles']);
    if (lists.some(([key]) => key !== 'canvas')) {
      fail('A .user.adp lists no elements: they are in the .adp beside it.');
    }
    const settings: UserSettings = {
      header: headerOf(source),
      canvas: linesOf(lists, true, lineOf).canvas as PlaceLine[],
    };
    if (keys.has('view')) {
      settings.view = view(keys.get('view'), 'view');
    }
    if (keys.has('showAllFiles')) {
      settings.showAllFiles = flag(keys.get('showAllFiles'), 'showAllFiles');
    }
    return { settings, plain: plainOfUser(settings) };
  });

/* ---- as a plain value, for the schema of a kind ---------------------------------------------------------------- */

export function plainOf(settings: Settings): Record<string, unknown> {
  const plain: Record<string, unknown> = { id: settings.id, name: settings.name, kind: settings.kind };
  if (settings.icon !== undefined) {
    plain.icon = settings.icon;
  }
  if (settings.colour !== undefined) {
    plain.colour = settings.colour;
  }
  if (settings.view !== undefined) {
    plain.view = settings.view;
  }
  if (settings.showAllFiles !== undefined) {
    plain.showAllFiles = settings.showAllFiles;
  }
  if (settings.accepts) {
    plain.accepts = settings.accepts;
  }
  if (settings.tools) {
    plain.tools = settings.tools;
  }
  if (settings.link) {
    plain.link = settings.link;
  }
  /* the keys of a kind on an entry are checked as they are read (entry-keys.ts), and are not of the common form */
  if (settings.children.length) {
    plain.children = settings.children.map(({ keys: _keys, ...entry }) => entry);
  }
  if (settings.canvas.length) {
    plain.canvas = settings.canvas;
  }
  if (settings.from) {
    plain.from = settings.from;
  }
  if (settings.components?.length) {
    plain.components = settings.components;
  }
  if (settings.sections?.length) {
    plain.sections = settings.sections;
  }
  if (settings.account) {
    plain.account = settings.account;
  }
  if (settings.settings && Object.keys(settings.settings).length) {
    plain.settings = settings.settings;
  }
  return plain;
}
export function plainOfUser(settings: UserSettings): Record<string, unknown> {
  const plain: Record<string, unknown> = {};
  if (settings.view !== undefined) {
    plain.view = settings.view;
  }
  if (settings.showAllFiles !== undefined) {
    plain.showAllFiles = settings.showAllFiles;
  }
  if (settings.canvas.length) {
    plain.canvas = settings.canvas;
  }
  return plain;
}

/* ---- writing --------------------------------------------------------------------------------------------------- */

/* a word that YAML reads as a text when it stands by itself: an id, a kind, a name on disk. An id of digits alone, or
   one that reads as a number in another notation, is not such a word and is written between quotes */
const PLAIN = /^[A-Za-z0-9_][A-Za-z0-9._@/+-]*$/;
const NOT_A_TEXT = /^(true|false|null|yes|no|on|off|y|n|nan|inf)$/i;
const A_NUMBER = /^([0-9]+(\.[0-9]*)?([eE][-+]?[0-9]+)?|0o[0-7]+|0x[0-9a-fA-F]+)$/;
/* the characters some tools take for the end of a line, which a text between quotes may hold and a line may not */
const BREAKS = new RegExp(`[${[0x85, 0x2028, 0x2029, 0xfeff].map(code => String.fromCharCode(code)).join('')}]`, 'g');
/* a text between quotes, on one line whatever it holds */
export const quoted = (value: string): string =>
  JSON.stringify(value).replace(BREAKS, found => '\\u' + found.charCodeAt(0).toString(16).padStart(4, '0'));
export const word = (value: string): string =>
  PLAIN.test(value) && !NOT_A_TEXT.test(value) && !A_NUMBER.test(value) ? value : quoted(value);

/* one child, on one line */
const entryLine = (entry: Entry): string =>
  entry.folder !== undefined
    ? `  - { id: ${word(entry.id)}, folder: ${word(entry.folder)} }`
    : entry.name === undefined && entry.kind === undefined
      ? `  - { id: ${word(entry.id)}, file: ${word(entry.file ?? '')} }`
      : `  - { id: ${word(entry.id)}, file: ${word(entry.file ?? '')}, name: ${quoted(entry.name ?? '')}, kind: ${word(entry.kind ?? '')}${entry.icon ? `, icon: ${word(entry.icon)}` : ''}${entry.colour ? `, colour: ${word(entry.colour)}` : ''}${entry.tools?.length ? `, tools: [${entry.tools.map(word).join(', ')}]` : ''}${keysOf(entry)} }`;
/* the keys of its kind an entry carries, in the order its kind lists them, then any its kind no longer names */
function keysOf(entry: Entry): string {
  if (!entry.keys) {
    return '';
  }
  const order = entryKeysOf(entry.kind).map(one => one.key);
  const keys = Object.keys(entry.keys).sort(
    (a, b) => (order.indexOf(a) + 1 || order.length + 1) - (order.indexOf(b) + 1 || order.length + 1),
  );
  return keys
    .map(
      key =>
        `, ${word(key)}: ${word(present(present(entry.keys, 'entry.keys')[key], "present(entry.keys, 'entry.keys')[key]"))}`,
    )
    .join('');
}
/* one thing on the canvas, on one line */
const canvasLine = (line: CanvasLine): string =>
  isPlace(line)
    ? `  - { place: ${word(line.place)}, x: ${line.x}, y: ${line.y} }`
    : isFlow(line)
      ? `  - { from: ${word(line.from)}, to: ${word(line.to)} }`
      : `  - { note: ${word(line.note)}${line.of !== undefined ? `, of: ${word(line.of)}` : ''}, by: ${quoted(line.by)}, at: ${quoted(line.at)}, colour: ${word(line.colour)}, box: { x: ${line.box.x}, y: ${line.box.y}, width: ${line.box.width}, height: ${line.box.height} }${line.of !== undefined ? '' : `, text: ${quoted(line.text)}`} }`;

/* what is known of one section of a web page, on one line */
const sectionLine = (section: SectionLine): string =>
  `  - { id: ${word(section.id)}, name: ${quoted(section.name)}` +
  (section.type ? `, type: ${section.type}` : '') +
  (section.component ? `, component: ${word(section.component)}` : '') +
  (section.binding ? `, binding: ${quoted(section.binding)}` : '') +
  (section.refresh ? `, refresh: ${quoted(section.refresh)}` : '') +
  (section.unbound ? ', unbound: true' : '') +
  ' }';

/* the text of an .adp */
export function writeSettings(settings: Settings): string {
  const lines = [
    ...settings.header,
    `id: ${word(settings.id)}`,
    `name: ${quoted(settings.name)}`,
    `kind: ${word(settings.kind)}`,
  ];
  if (settings.icon) {
    lines.push(`icon: ${word(settings.icon)}`);
  }
  if (settings.colour) {
    lines.push(`colour: ${word(settings.colour)}`);
  }
  if (settings.account) {
    lines.push(
      `account: { email: ${quoted(settings.account.email)}, state: ${settings.account.state}, created: ${quoted(settings.account.created)} }`,
    );
  }
  if (settings.settings && Object.keys(settings.settings).length) {
    lines.push(
      `settings: { ${Object.entries(settings.settings)
        .map(([key, value]) => `${word(key)}: ${typeof value === 'string' ? word(value) : value}`)
        .join(', ')} }`,
    );
  }
  if (settings.view && settings.view !== 'logical') {
    lines.push(`view: ${settings.view}`);
  }
  if (settings.showAllFiles) {
    lines.push('showAllFiles: true');
  }
  if (settings.accepts) {
    lines.push(`accepts: [${settings.accepts.map(word).join(', ')}]`);
  }
  if (settings.tools?.length) {
    lines.push(`tools: [${settings.tools.map(word).join(', ')}]`);
  }
  if (settings.link) {
    lines.push('link:', `  repository: ${word(settings.link.repository)}`);
    if (settings.link.ref) {
      lines.push(`  ref: ${word(settings.link.ref)}`);
    }
    if (settings.link.root) {
      lines.push(`  root: ${word(settings.link.root)}`);
    }
  }
  if (settings.children.length) {
    lines.push('children:', ...settings.children.map(entryLine));
  }
  if (settings.canvas.length) {
    lines.push('canvas:', ...settings.canvas.map(canvasLine));
  }
  if (settings.from) {
    lines.push(`from: ${quoted(settings.from)}`);
  }
  if (settings.components?.length) {
    lines.push(`components: [${settings.components.map(quoted).join(', ')}]`);
  }
  if (settings.sections?.length) {
    lines.push('sections:', ...settings.sections.map(sectionLine));
  }
  return lines.join('\n') + '\n';
}

/* the text of a .user.adp */
export function writeUserSettings(settings: UserSettings): string {
  const lines = [...settings.header];
  if (settings.view) {
    lines.push(`view: ${settings.view}`);
  }
  if (settings.showAllFiles !== undefined) {
    lines.push(`showAllFiles: ${settings.showAllFiles}`);
  }
  if (settings.canvas.length) {
    lines.push('canvas:', ...settings.canvas.map(canvasLine));
  }
  return lines.length ? lines.join('\n') + '\n' : '';
}
