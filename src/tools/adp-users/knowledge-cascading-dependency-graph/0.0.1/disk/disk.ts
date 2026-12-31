/* The file of a cascading dependency graph (project-format.md, section 17): one `<name>.adp` that holds what
   identifies the document, then its elements, its dependencies and the notes on it, each on a line of its own, read from its text and
   written back. Its lines are read by the grammar of grammar.ts, which @etalii/lark parses; what a line holds is
   checked here, and the first thing that is not as section 17 says is the error the file is read as, with its line.
   A graph is written in one form: a file in that form that is read and written again is the same text, and a change
   differs in the lines of what changed and in no other. Nothing here reads a disk. */
import type { Node, Token, Tree } from '@etalii/lark';
import { cascadingParser } from './grammar';
import { ID, KNOCKOUT, LEAST, MOST, ROUTES, STRAIGHT } from './values';
import type { CascadingDependency, CascadingDocument, CascadingElement, CascadingRoute } from '../document';
import type { KeptNote } from '../../../../../core/platform/notes/notes';
import { NOTE_KEYS, noteLine } from '../../../../../core/platform/notes/notes-as-lines';
import { headerOf, quoted, word } from '../../../../ide/ide-settings/0.0.1/disk/public';
import { IDENTITY, identityLines, type DocumentIdentity } from '../../../../ide/ide-hierarchy/0.0.1/disk/public';
import type { DiskForm, FormRead } from '../../../../../core/platform/disk';
import { present } from '../../../../../core/platform/present';

/* the kind a file of this tool names, without its version */
export const FILE_KIND = 'adp/knowledge-cascading-dependency-graph';
/* the keys of the file, in the order they are written: what identifies it, and its lists */
const LISTS = ['elements', 'dependencies', 'notes'] as const;
type List = (typeof LISTS)[number];
const TOP = [...IDENTITY, ...LISTS] as readonly string[];
/* the keys of an element and of a dependency, in the order they are written */
const ELEMENT = ['id', 'name', 'x', 'y', 'knockout', 'warning', 'critical'] as const;
const DEPENDENCY = ['id', 'from', 'to', 'route'] as const;

/* what keeps a file from being read, with the line it is on */
class Unreadable extends Error {}
const fail = (line: number | undefined, message: string): never => {
  throw new Unreadable(line ? `Line ${line}: ${message}` : message);
};

const isTree = (node: Node | undefined): node is Tree => !!node && 'data' in node;
const tokenOf = (node: Node | undefined): Token | undefined => (node && !isTree(node) ? node : undefined);

/* a value of the file as it was written: its text, whether it was between quotes, and its line */
interface Value {
  text: string;
  quoted: boolean;
  line: number;
}
function valueOf(node: Tree): Value {
  const token = present(tokenOf(node.children[0]), 'tokenOf(node.children[0])');
  const raw = token.value;
  const line = token.line ?? 0;
  if (node.data === 'plain') {
    return { text: raw, quoted: false, line };
  }
  if (raw.startsWith("'")) {
    return { text: raw.slice(1, -1).replaceAll("''", "'"), quoted: true, line };
  }
  try {
    return { text: JSON.parse(raw) as string, quoted: true, line };
  } catch {
    return fail(line, `${raw} is not a text between double quotes: a backslash starts one of the escapes of JSON.`);
  }
}

/* what a value is, as its key holds it */
const textOf = (value: Value, what: string): string =>
  value.text === '' && !value.quoted ? fail(value.line, `${what} is empty.`) : value.text;
const NUMBER = /^-?(0|[1-9][0-9]*)(\.[0-9]+)?$/;
function numberOf(value: Value, what: string): number {
  if (value.quoted || !NUMBER.test(value.text)) {
    fail(value.line, `${what} is "${value.text}", and is a number.`);
  }
  const number = Number(value.text);
  return number === 0 ? 0 : number;
}
function percentOf(value: Value, what: string): number {
  const number = numberOf(value, what);
  return Number.isInteger(number) && number >= LEAST && number <= MOST
    ? number
    : fail(value.line, `${what} is ${value.text}, and is a whole number from ${LEAST} to ${MOST}.`);
}
function flagOf(value: Value, what: string): boolean {
  if (!value.quoted && (value.text === 'true' || value.text === 'false')) {
    return value.text === 'true';
  }
  return fail(value.line, `${what} is "${value.text}", and is true or false.`);
}
const idOf = (value: Value, what: string): string =>
  ID.test(value.text)
    ? value.text
    : fail(value.line, `${what} is "${value.text}", and is made of letters, digits, _ and -, at most 60.`);

/* the fields of an entry by their keys, each once and each one the entry may have */
function fieldsOf(mapping: Tree, line: number, what: string, keys: readonly string[]): Map<string, Value> {
  const fields = new Map<string, Value>();
  for (const field of mapping.children) {
    if (!isTree(field)) {
      continue;
    }
    const key = present(tokenOf(field.children[0]), 'tokenOf(field.children[0])').value;
    if (!keys.includes(key)) {
      fail(line, `${what} has the key "${key}", and has only ${keys.join(', ')}.`);
    }
    if (fields.has(key)) {
      fail(line, `${what} has the key "${key}" twice.`);
    }
    fields.set(key, valueOf(field.children[1] as Tree));
  }
  return fields;
}
const needed = (fields: Map<string, Value>, key: string, line: number, what: string): Value =>
  fields.get(key) ?? fail(line, `${what} has no ${key}.`);

function elementOf(mapping: Tree, line: number): CascadingElement {
  const what = 'An element';
  const fields = fieldsOf(mapping, line, what, ELEMENT);
  const element: CascadingElement = {
    id: idOf(needed(fields, 'id', line, what), 'Its id'),
    name: textOf(needed(fields, 'name', line, what), 'Its name'),
    x: numberOf(needed(fields, 'x', line, what), 'Its x'),
    y: numberOf(needed(fields, 'y', line, what), 'Its y'),
    knockout: fields.has('knockout')
      ? percentOf(present(fields.get('knockout'), "fields.get('knockout')"), 'Its knockout')
      : KNOCKOUT,
  };
  if (fields.has('warning')) {
    element.warning = percentOf(present(fields.get('warning'), "fields.get('warning')"), 'Its warning');
  }
  if (fields.has('critical') && flagOf(present(fields.get('critical'), "fields.get('critical')"), 'Its critical')) {
    element.critical = true;
  }
  return element;
}
function routeOf(value: Value): CascadingRoute {
  return (ROUTES as readonly string[]).includes(value.text) && !value.quoted
    ? (value.text as CascadingRoute)
    : fail(value.line, `Its route is "${value.text}", and is ${ROUTES.join(', ')}.`);
}
function dependencyOf(mapping: Tree, line: number): CascadingDependency {
  const what = 'A dependency';
  const fields = fieldsOf(mapping, line, what, DEPENDENCY);
  const dependency: CascadingDependency = {
    id: idOf(needed(fields, 'id', line, what), 'Its id'),
    from: idOf(needed(fields, 'from', line, what), 'Its from'),
    to: idOf(needed(fields, 'to', line, what), 'Its to'),
  };
  /* a straight line is written as none, and read as none */
  if (fields.has('route')) {
    const route = routeOf(present(fields.get('route'), "fields.get('route')"));
    if (route !== STRAIGHT) {
      dependency.route = route;
    }
  }
  return dependency;
}
function noteOf(mapping: Tree, line: number): KeptNote {
  const what = 'A note';
  const fields = fieldsOf(mapping, line, what, NOTE_KEYS);
  const of = (key: (typeof NOTE_KEYS)[number]): Value => needed(fields, key, line, what);
  const author = fields.get('author')?.text;
  const addedAt = fields.get('addedAt')?.text;
  return {
    id: idOf(of('id'), 'Its id'),
    text: of('text').text,
    colour: textOf(of('colour'), 'Its color'),
    x: numberOf(of('x'), 'Its x'),
    y: numberOf(of('y'), 'Its y'),
    width: numberOf(of('width'), 'Its width'),
    height: numberOf(of('height'), 'Its height'),
    ...(author === undefined ? {} : { author }),
    ...(addedAt === undefined ? {} : { addedAt }),
  };
}

/* the line of an entry, which is that of its dash */
const lineOfEntry = (entry: Tree): number => {
  const mapping = entry.children.find(isTree);
  const first = mapping?.children.find(isTree);
  return tokenOf(first?.children[0])?.line ?? tokenOf(entry.children[0])?.line ?? 0;
};

/* what a file read as: what identifies the document and the graph; or why it cannot be read */
export type CascadingRead = { identity: DocumentIdentity; graph: CascadingDocument } | { error: string };

/* Reads a graph's file whole, or not at all. */
export function readCascading(source: string): CascadingRead {
  let tree: Tree;
  try {
    tree = cascadingParser().parse(source.endsWith('\n') ? source : source + '\n');
  } catch (error) {
    const at = error as { line?: number; column?: number; token?: { type: string; value: string } };
    if (at.line === undefined) {
      return { error: `The file cannot be read: ${String(error)}` };
    }
    const where = `Line ${at.line}, column ${at.column}`;
    return {
      error: at.token
        ? `${where}: ${JSON.stringify(at.token.value)} is not expected here. A line is a key with its value, a key a list follows, or "- { ... }", an entry of that list.`
        : `${where}: this is not a part of a line of the file.`,
    };
  }
  try {
    const found = new Map<string, Value>();
    const graph: CascadingDocument = { elements: [], dependencies: [] };
    let list: List | undefined;
    for (const line of tree.children) {
      if (!isTree(line)) {
        continue;
      }
      if (line.data === 'entry') {
        const at = lineOfEntry(line);
        const mapping = present(line.children.find(isTree), 'line.children.find(isTree)');
        if (list === 'elements') {
          graph.elements.push(elementOf(mapping, at));
        } else if (list === 'dependencies') {
          graph.dependencies.push(dependencyOf(mapping, at));
        } else if (list === 'notes') {
          (graph.notes ??= []).push(noteOf(mapping, at));
        } else {
          fail(at, 'An entry belongs under "elements:", "dependencies:" or "notes:".');
        }
        continue;
      }
      const keyToken = present(tokenOf(line.children[0]), 'tokenOf(line.children[0])');
      const key = keyToken.value;
      const value = line.children[1];
      if (!TOP.includes(key)) {
        fail(keyToken.line, `"${key}" is not a key of the file, which has ${TOP.join(', ')}.`);
      }
      if ((LISTS as readonly string[]).includes(key)) {
        if (value) {
          fail(keyToken.line, `"${key}:" is followed by its entries, each on a line of its own.`);
        }
        /* a list twice, as a merge can leave it, is read as one */
        list = key as List;
        continue;
      }
      if (!value) {
        fail(keyToken.line, `"${key}" has no value.`);
      }
      if (found.has(key)) {
        fail(keyToken.line, `"${key}" is in the file twice.`);
      }
      if (list) {
        fail(keyToken.line, `"${key}" comes before the lists of the file.`);
      }
      found.set(key, valueOf(value as Tree));
    }
    const identity: DocumentIdentity = {
      header: headerOf(source),
      id: textOf(found.get('id') ?? fail(undefined, 'The file has no id.'), 'Its id'),
      name: (found.get('name') ?? fail(undefined, 'The file has no name.')).text,
      kind: textOf(found.get('kind') ?? fail(undefined, 'The file has no kind.'), 'Its kind'),
    };
    if (!identity.kind.startsWith(FILE_KIND + '@')) {
      fail(
        present(found.get('kind'), "found.get('kind')").line,
        `The kind is "${identity.kind}", and is ${FILE_KIND} with its version.`,
      );
    }
    if (found.has('icon')) {
      identity.icon = textOf(present(found.get('icon'), "found.get('icon')"), 'Its icon');
    }
    if (found.has('colour')) {
      identity.colour = textOf(present(found.get('colour'), "found.get('colour')"), 'Its color');
    }
    return { identity, graph };
  } catch (error) {
    if (error instanceof Unreadable) {
      return { error: error.message };
    }
    throw error;
  }
}

/* ---- writing ------------------------------------------------------------------------------------------------- */

/* a place, with one decimal at most, in its shortest form */
const placeText = (value: number): string => {
  const rounded = Math.round(value * 10) / 10;
  return String(rounded === 0 ? 0 : rounded);
};
/* the line of an element and of a dependency, as the file holds it */
export const elementLine = (element: CascadingElement): string =>
  `  - { ${[
    `id: ${word(element.id)}`,
    `name: ${quoted(element.name)}`,
    `x: ${placeText(element.x)}`,
    `y: ${placeText(element.y)}`,
    `knockout: ${element.knockout}`,
    element.warning !== undefined && `warning: ${element.warning}`,
    element.critical && 'critical: true',
  ]
    .filter(Boolean)
    .join(', ')} }`;
export const dependencyLine = (dependency: CascadingDependency): string =>
  `  - { id: ${word(dependency.id)}, from: ${word(dependency.from)}, to: ${word(dependency.to)}${
    dependency.route && dependency.route !== STRAIGHT ? `, route: ${dependency.route}` : ''
  } }`;

/* the text of a graph's file: what identifies it, and every element, dependency and note on a line of its own */
export function writeCascading(identity: DocumentIdentity, graph: CascadingDocument): string {
  const lines = identityLines(identity);
  if (graph.elements.length) {
    lines.push('elements:', ...graph.elements.map(elementLine));
  }
  if (graph.dependencies.length) {
    lines.push('dependencies:', ...graph.dependencies.map(dependencyLine));
  }
  if (graph.notes?.length) {
    lines.push('notes:', ...graph.notes.map(noteLine));
  }
  return lines.join('\n') + '\n';
}

/* a graph as the form of a project on disk reads and writes it (src/core/platform/disk.ts) */
export const form: DiskForm<CascadingDocument> = {
  read: (source): FormRead<CascadingDocument> => {
    const read = readCascading(source);
    return 'error' in read ? read : { identity: read.identity, document: read.graph };
  },
  write: writeCascading,
  empty: () => ({ elements: [], dependencies: [] }),
};
