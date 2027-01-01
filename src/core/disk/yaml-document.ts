/* The file of a document that is YAML (project-format.md, section 11): what a tool keeps as plain data, as the nodes and
   flows of a Sankey diagram. A tool states its form with yamlForm, in its disk/ folder, and reads no YAML itself.

   A file is written in one form: a key of the document to a line, and each entry of a list on a line of its own, so that
   a change differs in the lines of what changed, and git merges two people who each add an entry without a conflict. A
   file that is an .adp says first what identifies the document (identity.ts); one with an ending of its own, as .tml,
   holds the document alone, because its level says what it is.

   What was kept as JSON before is read as well, because JSON is YAML. Nothing here reads a disk. */
import { nth, perhaps } from '../platform/present';
import { isMap, isScalar, isSeq, parseDocument } from 'yaml';
import type { DiskForm, TextForm } from '../platform/disk';
import { IDENTITY, identityLines, identityOf } from './identity';
import type { DocumentIdentity } from '../platform/adp-file';
import { quoted, word } from './write-settings';
import { Unreadable } from './pairs-of';
import { keyNow, spelledNow } from '../platform/texts/former-keys';
import type { Node } from 'yaml';
import { ignored } from '../log';

type Values = Record<string, unknown>;
const isPlain = (value: unknown): value is Values => !!value && typeof value === 'object' && !Array.isArray(value);

/* ---- writing ------------------------------------------------------------------------------------------------- */

/* a key, as it is where that is a word; YAML 1.2 reads y and n as the texts they are, as x and y of a place */
const keyOf = (key: string): string =>
  /^[A-Za-z_][\w-]*$/.test(key) && !/^(true|false|null)$/i.test(key) ? key : quoted(key);
/* a value on one line, whatever it holds; what JSON leaves out of a file is left out of this one too */
function flow(value: unknown): string {
  if (typeof value === 'string') {
    return word(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(one => flow(one ?? null)).join(', ')}]`;
  }
  if (isPlain(value)) {
    const members = Object.entries(value).filter(([, held]) => held !== undefined);
    return members.length ? `{ ${members.map(([key, held]) => `${keyOf(key)}: ${flow(held)}`).join(', ')} }` : '{}';
  }
  /* a number, true, false or null, which YAML writes as JSON does; a number that is none is null there */
  return perhaps(JSON.stringify(value)) ?? 'null';
}
/* The lines of a list, an entry to a line. An entry that is itself a list with a list of lists in it, as the section of a
   form with its settings, has each of those on a line of its own as well. */
const isList = (value: unknown): value is unknown[] => Array.isArray(value);
const isListOfLists = (value: unknown): boolean => isList(value) && value.length > 0 && value.every(isList);
const isSpread = (value: unknown): value is unknown[] =>
  isListOfLists(value) || (isList(value) && value.some(isListOfLists));
function entriesOf(list: readonly unknown[]): string[] {
  return list.flatMap(one =>
    isSpread(one) ? entriesOf(one).map((line, at) => (at ? '  ' : '- ') + line) : [`- ${flow(one ?? null)}`],
  );
}
/* the lines of a document: a key to a line, an entry of a list and a member of a map to a line under it */
function linesOf(document: Values): string[] {
  return Object.entries(document).flatMap(([key, value]) => {
    if (value === undefined) {
      return [];
    }
    if (Array.isArray(value) && value.length) {
      return [`${keyOf(key)}:`, ...entriesOf(value).map(line => `  ${line}`)];
    }
    if (isPlain(value) && Object.keys(value).length) {
      return [
        `${keyOf(key)}:`,
        ...Object.entries(value).flatMap(([name, held]) =>
          held === undefined ? [] : [`  ${keyOf(name)}: ${flow(held)}`],
        ),
      ];
    }
    return [`${keyOf(key)}: ${typeof value === 'string' ? quoted(value) : flow(value)}`];
  });
}
const textOf = (lines: readonly string[]): string => (lines.length ? lines.join('\n') + '\n' : '{}\n');
const jsonOf = (document: unknown): string => JSON.stringify(document, null, 2) + '\n';

/* ---- reading ------------------------------------------------------------------------------------------------- */

/* what a file holds: what identifies the document, by its keys, and the document */
interface Held {
  identity: Map<string, Node | null>;
  document: Values;
}
const looksJson = (source: string): boolean => /^\s*\{/.test(source);

/* Reads a file whole, or throws why it cannot be read. identified: its first keys say what the document is, and are
   no part of it. */
function heldIn(source: string, identified: boolean): Held {
  if (looksJson(source)) {
    try {
      const read = spelledNow(JSON.parse(source)) as Values;
      return { identity: new Map(), document: read };
    } catch (error) {
      /* no JSON, and a map between braces is YAML all the same: read as that */ ignored('disk/yaml-document')(error);
    }
  }
  const parsed = parseDocument(source, { uniqueKeys: false, schema: 'core', version: '1.2' });
  if (parsed.errors.length) {
    throw new Unreadable(`It is not YAML: ${nth(parsed.errors, 0).message.split('\n')[0]}`);
  }
  if (!isMap(parsed.contents)) {
    throw new Unreadable('It is not a document: it holds no key with a value.');
  }
  const identity = new Map<string, Node | null>();
  const document: Values = {};
  for (const { key, value } of parsed.contents.items) {
    const name = isScalar(key) ? keyNow(String(key.value)) : '';
    if (!name || name === '__proto__') {
      throw new Unreadable('A key of it is not a text.');
    }
    if (identified && (IDENTITY as readonly string[]).includes(name)) {
      if (identity.has(name)) {
        throw new Unreadable(`"${name}" is in the file twice.`);
      }
      identity.set(name, value);
      continue;
    }
    const held: unknown = spelledNow((value as Node | null)?.toJS(parsed) ?? null);
    const before = document[name];
    if (before === undefined) {
      document[name] = held;
    } else if (Array.isArray(before) && (isSeq(value) || held === null)) {
      /* a list twice, as a merge of two people's changes can leave it, is read as one */
      document[name] = [...(before as unknown[]), ...((held as unknown[] | null) ?? [])];
    } else {
      throw new Unreadable(`"${name}" is in the file twice.`);
    }
  }
  return { identity, document };
}
const identityIn = (held: Held, source: string): DocumentIdentity | undefined =>
  held.identity.has('id') && held.identity.has('name') && held.identity.has('kind')
    ? identityOf(held.identity, source)
    : undefined;

/** The form of a tool's documents whose file is YAML. identified: the file is an .adp, which says itself what the
    document is; without it, the level the file is in says that. empty is what a document nothing was written of yet
    holds. json: what a file that is no .adp is written as where JSON is meant: kept leaves a file that holds JSON as
    JSON, and only always writes it, for a file whose name says that it is JSON. */
export function yamlForm<D extends object>(says: {
  identified: boolean;
  empty: () => D;
  json?: 'kept' | 'only';
}): DiskForm<D> & { text: TextForm<D> } {
  const { identified, empty, json } = says;
  const written = (identity: DocumentIdentity | undefined, document: D): string =>
    textOf([...(identity ? identityLines(identity) : []), ...linesOf(document as Values)]);
  return {
    empty,
    read: source => {
      try {
        const held = heldIn(source, true);
        const identity = identityIn(held, source);
        return identity
          ? { identity, document: held.document as D }
          : { error: `The file does not say its ${IDENTITY.find(key => !held.identity.has(key))}.` };
      } catch (error) {
        if (error instanceof Unreadable) {
          return { error: error.message };
        }
        throw error;
      }
    },
    write: written,
    text: {
      read: source => heldIn(source, identified).document,
      write: (document, was) => {
        if (!identified) {
          return json === 'only' || (json === 'kept' && looksJson(was ?? ''))
            ? jsonOf(document)
            : written(undefined, document);
        }
        /* An .adp keeps what it says of itself. A file with an older ending, which says nothing of itself, stays what
           it is: the JSON its name says, or the YAML it holds, as a Tension graph's .tg. */
        if (!was?.trim() || looksJson(was)) {
          return jsonOf(document);
        }
        return written(identityIn(heldIn(was, true), was), document);
      },
      shared: (identity, document) =>
        json === 'only' ? jsonOf(document) : written(identified ? identity : undefined, document),
    },
  };
}
