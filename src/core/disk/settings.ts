/* The settings of a folder as its files hold them (project-format.md, sections 3 to 7, and 12.2 for what a web page
   keeps there): the shared `.adp` and a person's own `.user.adp`, read from their text and written back. A file that is read and written with nothing changed is the
   same text, and a change rewrites only the lines it is about.

   Everything a level lists is one line: a child, a place on the canvas, an arrow, a note, a section of a web page. Git
   merges an `.adp` by
   keeping the lines of both sides, and a line that is whole by itself stays readable wherever such a merge puts it.
   Nothing here reads a disk. */
import { type Node, isScalar, isSeq } from 'yaml';
import { Unreadable, fail, pairsOf } from './pairs-of';
import {
  ACCOUNT_STATES,
  type AccountLine,
  type AccountState,
  type CanvasLine,
  type Entry,
  type FlowLine,
  type KeptLink,
  type NoteLine,
  type PlaceLine,
  SECTION_TYPES,
  type SectionKind,
  type SectionLine,
  type View,
  isFlow,
  isNote,
  isPlace,
} from '../platform/adp-file';
import { iconColors } from '../platform/kind/symbols';
import { entryKeysOf, entryValueFault, kindKnown } from '../loader/entry-keys';
import { typeNow } from '../platform/formerly';
import { isAdpDocument } from '../storage/rules/names-and-paths';
import { shortGuidOf } from '../storage/ids';

/* the texts among these keys of a map that it has: an object is made of its keys at once and never written by a key that
   is worked out, as Aikido asks for it (js_prototype_pollution_recursive_func_call; Peter, 2026-12-23) */
const textsOf = <K extends string>(
  found: Map<string, Node | null>,
  what: string,
  keys: readonly K[],
): Partial<Record<K, string>> =>
  Object.fromEntries(
    keys.filter(key => found.has(key)).map(key => [key, text(found.get(key), `${what}, ${key}`)]),
  ) as Partial<Record<K, string>>;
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
export const view = (node: Node | null | undefined, what: string): View => {
  const value = text(node, what);
  return value === 'logical' || value === 'files' ? value : fail(`${what} is neither logical nor files.`);
};
export const list = (node: Node | null | undefined, what: string): Node[] =>
  node == null ? [] : isSeq(node) ? (node.items as Node[]) : fail(`${what} is not a list.`);
/* the color of an icon: one of the eight an icon is drawn in */
export const iconColor = (node: Node | null | undefined, what: string): string => {
  const value = text(node, what);
  return iconColors().includes(value)
    ? value
    : fail(`${what} is "${value}", and is one of ${iconColors().join(', ')}.`);
};

/* the tools added to an element: types of tools without a version, each once */
const TOOL_TYPE = /^[a-z]+\/[a-z0-9]+(-[a-z0-9]+)*$/;
/* The tools a file switches on or off. */
export function toolsOf(node: Node | null | undefined, what: string): string[] {
  const tools = list(node, what).map((item, at) => text(item, `${what}, ${at + 1}`));
  for (const tool of tools) {
    if (!TOOL_TYPE.test(tool)) {
      fail(`${what} names "${tool}", which is no tool: a tool is named as adp/its-folder.`);
    }
  }
  return [...new Set(tools)];
}
/* The types a level accepts, each tool type once, where it is first named: a tool type is the same with its version and
   without (takenBy, project.ts). Both reading and writing an .adp ask it, so no change of one leaves a type twice. */
export function acceptsOnce(types: readonly string[]): string[] {
  const named = new Set<string>();
  return types.filter(type => {
    const [bare = type] = type.split('@');
    return !named.has(bare) && !!named.add(bare);
  });
}
const ENTRY = ['id', 'folder', 'file', 'name', 'kind', 'icon', 'color', 'tools'] as const;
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
  const entry: Entry = {
    id: text(found.get('id'), `${what}, id`),
    ...textsOf(found, what, ['folder', 'file', 'name', 'kind', 'icon']),
  };
  /* a kind named as it was called before is read as it is called now, and written so (ToolKind.formerly) */
  if (entry.kind) {
    entry.kind = typeNow(entry.kind);
  }
  if (found.has('color')) {
    entry.color = iconColor(found.get('color'), `${what}, color`);
  }
  if (found.has('tools')) {
    entry.tools = toolsOf(found.get('tools'), `${what}, tools`);
  }
  const values = new Map<string, string>();
  for (const { key, schema } of own) {
    if (!found.has(key)) {
      continue;
    }
    const value = text(found.get(key), `${what}, ${key}`);
    const fault = entryValueFault(schema, value);
    if (fault) {
      fail(`${what}, ${key} ${fault}.`);
    }
    values.set(key, value);
  }
  for (const key of kept) {
    values.set(key, text(found.get(key), `${what}, ${key}`));
  }
  if (values.size) {
    entry.keys = Object.fromEntries(values);
  }
  if (!!entry.folder === !!entry.file) {
    fail(`${what} names neither one folder nor one file.`);
  }
  if (entry.folder && (entry.name || entry.kind || entry.icon || entry.color || entry.tools)) {
    fail(`${what} is a folder: its name, kind, icon, color and tools are in the folder's own .adp.`);
  }
  if (entry.file && isAdpDocument(entry.file) && !entry.name && !entry.kind) {
    if (entry.icon) {
      fail(`${what} is an .adp of its own: its icon is in that file.`);
    }
    if (entry.color) {
      fail(`${what} is an .adp of its own: its color is in that file.`);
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
  const found = once(keys, what, ['note', 'of', 'by', 'at', 'color', 'box', 'text']);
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
    color: text(found.get('color'), `${what}, color`),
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
    section.type = type as SectionKind;
  }
  Object.assign(section, textsOf(found, what, ['component', 'binding', 'refresh']));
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
export function linesOf(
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
          canvas.splice(earlier, 1, line);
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

/* The link to a repository a file states. */
export function linkOf(node: Node | null | undefined): KeptLink {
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

/* The account a file states. */
export function accountOf(node: Node | null | undefined): AccountLine {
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
