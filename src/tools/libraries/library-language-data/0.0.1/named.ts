/* The schema a JSON or a YAML text names (etalii.adp spec 126, FR-037), found for the language tool that asks: one
   that is a file of the project, one that comes with Plicea, or, only where a person switched that on, one on the
   internet. Whatever it is, the text is checked; where its schema cannot be had, for its form only, with a sentence
   that says why. Nothing here reads a file or the network itself: the language tool hands over how. */
import type { DataForm, DataOf } from './asked';
import { nonEmpty, nth } from '../../../../core/platform/present';
import { ignored } from '../../../../core/log';

/** What a language tool hands over to find the schema a text names. */
export interface SchemaReach {
  /* the text of a file of the project, by its address from the project's root; undefined where it cannot be read */
  readonly text?: (address: string) => Promise<string | undefined>;
  /* the schemas that come with Plicea, each with its `$id` */
  readonly known: readonly object[];
  /* A schema on the internet: 'off' where the person did not switch fetching on, 'nowhere' where Plicea cannot fetch
     here, and else what fetches the text at an address, undefined where nothing came. */
  readonly internet: 'off' | 'nowhere' | ((address: string) => Promise<string | undefined>);
  /* what the language is called, as its settings are named in the sentence that says how to switch fetching on */
  readonly language: string;
}

/** What a text is held to: what the worker is asked with, beside the form of the text and the text itself. */
export type Held = Pick<DataOf, 'schemas' | 'names' | 'unheld'>;

/* the most schemas that are read for one text, and the most letters of one */
const MOST_SCHEMAS = 40;
const MOST_LETTERS = 2_000_000;
/* the JSON Schema drafts, which the language service holds itself */
const DRAFT = /^https?:\/\/json-schema\.org\/(?:schema|draft-0[467]\/schema|draft\/20(?:19-09|20-12)\/schema)#?$/;
/* where the schemas of a project are named, for the language service: no address of the internet */
const PROJECT = 'https://project.plicea.invalid/';
const absolute = (name: string): boolean => /^[a-z][a-z0-9+.-]*:/i.test(name);
const bare = (id: string): string => id.replace(/#$/, '');
const idOf = (schema: object): string | undefined => {
  const id = (schema as { $id?: unknown }).$id;
  return typeof id === 'string' ? id : undefined;
};

/** What a text calls its schema: the `$schema` of the object a JSON text is, or the comment at the top of a YAML text
    that names one (`# yaml-language-server: $schema=<name>`, or `# $schema: <name>`). Undefined where it names none. */
export function schemaNamed(as: DataForm, text: string): string | undefined {
  if (as === 'yaml') {
    for (const line of text.split('\n', 20)) {
      const said = line.trim();
      if (!said) {
        continue;
      }
      if (!said.startsWith('#')) {
        return undefined;
      }
      const at = said.indexOf('$schema');
      const name = at < 0 ? '' : said.slice(at + '$schema'.length).trim();
      if (name.startsWith('=') || name.startsWith(':')) {
        return nonEmpty(name.slice(1).trim().split(/\s/)[0]) ?? undefined;
      }
    }
    return undefined;
  }
  /* of the object itself, not of one inside it: before its key every object that opened has closed again */
  const head = text.slice(0, 8192);
  const key = /"\$schema"\s*:\s*"/.exec(head);
  if (!key) {
    return undefined;
  }
  let depth = 0;
  let quoted = false;
  for (let at = 0; at < key.index; at++) {
    const letter = head[at];
    if (quoted) {
      if (letter === '\\') {
        at++;
      } else if (letter === '"') {
        quoted = false;
      }
    } else if (letter === '"') {
      quoted = true;
    } else if (letter === '{' || letter === '[') {
      depth++;
    } else if (letter === '}' || letter === ']') {
      depth--;
    }
  }
  if (depth !== 1 || quoted) {
    return undefined;
  }
  const from = key.index + key[0].length;
  let end = from;
  while (end < head.length && head[end] !== '"') {
    end += head[end] === '\\' ? 2 : 1;
  }
  try {
    const name: unknown = JSON.parse(`"${head.slice(from, end)}"`);
    return typeof name === 'string' && name ? name : undefined;
  } catch {
    return undefined;
  }
}

/** The address of a file a text names beside itself, from the project's root: undefined where the name leads out of
    the project. A name that starts with a slash is from the project's root. */
export function besideAddress(address: string, name: string): string | undefined {
  const path = decodeURI(nth(nth(name.split('#'), 0).split('?'), 0));
  const parts = path.startsWith('/') ? [] : address.split('/').slice(0, -1);
  for (const part of path.split('/')) {
    if (part === '..') {
      if (!parts.length) {
        return undefined;
      }
      parts.pop();
    } else if (part && part !== '.') {
      parts.push(part);
    }
  }
  return parts.length ? parts.join('/') : undefined;
}

/* every schema another one refers to, by what the reference says before its sign */
function refsOf(schema: unknown, found = new Set<string>()): Set<string> {
  if (Array.isArray(schema)) {
    for (const one of schema) {
      refsOf(one, found);
    }
  } else if (schema && typeof schema === 'object') {
    for (const [key, value] of Object.entries(schema)) {
      if (key === '$ref' && typeof value === 'string') {
        const before = value.split('#')[0];
        if (before) {
          found.add(before);
        }
      } else {
        refsOf(value, found);
      }
    }
  }
  return found;
}

/** A schema that comes with Plicea, with every schema it refers to: undefined where none is named so. */
export function knownSchemas(known: readonly object[], id: string): object[] | undefined {
  const byId = new Map(known.flatMap(schema => (idOf(schema) ? [[bare(idOf(schema) ?? ''), schema] as const] : [])));
  if (!byId.has(bare(id))) {
    return undefined;
  }
  const all = new Map<string, object>();
  const take = (at: string): void => {
    const schema = byId.get(bare(at));
    if (!schema || all.has(bare(at)) || all.size >= MOST_SCHEMAS) {
      return;
    }
    all.set(bare(at), schema);
    for (const ref of refsOf(schema)) {
      try {
        take(new URL(ref, at).href);
      } catch (error) {
        /* a reference that is no address is the language service's to say */ ignored('library-language-data/named')(
          error,
        );
      }
    }
  };
  take(id);
  return [...all.values()];
}

const read = (text: string | undefined): object | undefined => {
  if (text === undefined || text.length > MOST_LETTERS) {
    return undefined;
  }
  try {
    const schema: unknown = JSON.parse(text);
    return schema && typeof schema === 'object' && !Array.isArray(schema) ? schema : undefined;
  } catch {
    return undefined;
  }
};

/* a schema of the project with the schemas it refers to beside it, each named by where it is */
async function projectSchemas(address: string, reach: SchemaReach): Promise<{ id: string; all: object[] } | string> {
  const all = new Map<string, object>();
  const take = async (at: string, id: string): Promise<string | undefined> => {
    if (all.has(id) || all.size >= MOST_SCHEMAS) {
      return undefined;
    }
    const text = await reach.text?.(at);
    if (text === undefined) {
      return `${at} is not a file of the project that can be read`;
    }
    const schema = read(text);
    if (!schema) {
      return `${at} is no JSON Schema`;
    }
    all.set(id, { ...schema, $id: id });
    for (const ref of refsOf(schema)) {
      let target: string;
      try {
        target = new URL(ref, id).href;
      } catch {
        continue;
      }
      if (absolute(ref)) {
        for (const known of knownSchemas(reach.known, target) ?? []) {
          all.set(bare(idOf(known) ?? ''), known);
        }
        continue;
      }
      const beside = besideAddress(at, ref);
      if (beside) {
        /* one that a schema refers to and is not there is the language service's to say, where it is used */
        await take(beside, target);
      }
    }
    return undefined;
  };
  const id = PROJECT + address.split('/').map(encodeURIComponent).join('/');
  const refused = await take(address, id);
  return refused ?? { id, all: [...all.values()] };
}

/* a schema of the internet with those it refers to there, fetched */
async function fetchedSchemas(
  name: string,
  textAt: (address: string) => Promise<string | undefined>,
): Promise<object[] | undefined> {
  const all = new Map<string, object>();
  const take = async (at: string): Promise<boolean> => {
    if (all.has(bare(at)) || all.size >= MOST_SCHEMAS) {
      return true;
    }
    const schema = read(await textAt(at).catch(ignored('library-language-data/named')));
    if (!schema) {
      return false;
    }
    all.set(bare(at), { ...schema, $id: at });
    for (const ref of refsOf(schema)) {
      try {
        const target = new URL(ref, at);
        if (target.protocol === 'https:' && !DRAFT.test(target.href)) {
          await take(target.href);
        }
      } catch (error) {
        /* as above */ ignored('library-language-data/named')(error);
      }
    }
    return true;
  };
  return (await take(name)) ? [...all.values()] : undefined;
}

/** What a text is held to, by the schema it names: found in the project, among what comes with Plicea or, where that
    is switched on, on the internet. A text that names none is held to none. */
export async function heldTo(as: DataForm, address: string, text: string, reach: SchemaReach): Promise<Held> {
  const name = schemaNamed(as, text);
  if (!name) {
    return {};
  }
  /* a JSON text names its schema itself: that name leads where this says, and nowhere else */
  const names = as === 'json' ? { names: name } : {};
  const formOnly = (why: string): Held => ({ ...names, unheld: `${why}, so this file is checked for its form only.` });
  if (DRAFT.test(name)) {
    return { schemas: { schema: name, all: [] } };
  }
  if (!absolute(name)) {
    const beside = besideAddress(address, name);
    if (!beside) {
      return formOnly(`The schema ${name} is outside the project`);
    }
    const found = await projectSchemas(beside, reach);
    return typeof found === 'string'
      ? formOnly(`The schema ${found}`)
      : { ...names, schemas: { schema: found.id, all: found.all } };
  }
  const known = knownSchemas(reach.known, name);
  if (known) {
    return { ...names, schemas: { schema: name, all: known } };
  }
  if (!/^https:/i.test(name)) {
    return formOnly(`The schema ${name} is neither in the project nor at an https address`);
  }
  if (reach.internet === 'off') {
    return formOnly(
      `The schema ${name} is on the internet, and schemas are fetched from there only where that is switched on (Settings > Tools > ${reach.language}, Fetch schemas from the internet)`,
    );
  }
  if (reach.internet === 'nowhere') {
    return formOnly(
      `The schema ${name} is on the internet, and Plicea fetches schemas from there on your own computer alone`,
    );
  }
  const fetched = await fetchedSchemas(name, reach.internet);
  return fetched
    ? { ...names, schemas: { schema: name, all: fetched } }
    : formOnly(`The schema ${name} could not be fetched, or is no JSON Schema`);
}
