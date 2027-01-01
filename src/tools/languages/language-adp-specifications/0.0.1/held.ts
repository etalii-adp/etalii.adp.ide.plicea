/* Which schema a file of one of ADP's languages is held to (etalii.adp spec 126, FR-040): the ending of the file says
   the language and what of it the file is, as the specifications of ADP say it: a `.dis` is a specification of DISL, a
   `.did` a definition of DID, a `.des` a specification of DESL, a `.ded` a definition of DED and a `.fbl` a document
   of FBL. The schema a file names itself (`$schema`) leads to the same one, whichever version of its address it
   writes: a later schema of a language keeps every earlier document valid. Nothing here reads a file or a disk. */
import type { DataSchemas } from '../../../libraries/library-language-data/0.0.1/public';

/** The language of an ending, and the part of its schema a file of that ending is. */
export const HELD: Readonly<Record<string, { readonly language: string; readonly is: string }>> = {
  '.dis': { language: 'disl', is: 'Specification' },
  '.did': { language: 'did', is: 'Definition' },
  '.des': { language: 'desl', is: 'Specification' },
  '.ded': { language: 'ded', is: 'Definition' },
  '.fbl': { language: 'fbl', is: 'Document' },
};

/** The name a file of an ending is held under, which no published schema has. */
export const heldAs = (language: string): string =>
  `https://plicea.net/tools/adp/language-adp-specifications/${language}.json`;

const idOf = (schema: object): string => {
  const { $id } = schema as { $id?: unknown };
  return typeof $id === 'string' ? $id : '';
};
/* the schema of a language among the copies, by the address it is published at */
const ofLanguage = (schemas: readonly object[], language: string): object | undefined =>
  schemas.find(schema => new RegExp(`/${language}/schema/[^/]+/${language}\\.schema\\.json$`).test(idOf(schema)));

/* the schemas one refers to at an address of their own, themselves included, each once */
function withReferred(schema: object, schemas: readonly object[], into: object[] = []): object[] {
  if (into.includes(schema)) {
    return into;
  }
  into.push(schema);
  for (const found of JSON.stringify(schema).matchAll(/"\$ref":"(https:[^"#]+)/g)) {
    const other = schemas.find(one => idOf(one) === found[1]);
    if (other) {
      withReferred(other, schemas, into);
    }
  }
  return into;
}

const SAYS = new Set(['description', 'title', '$id', '$schema', '$defs', '$comment']);
const QUOTED = new Set(['enum', 'const', 'default', 'examples']);
/** A schema as the data languages hold a text to it. One thing differs from how it is published: what stands beside a
    `$ref` holds as well as what the reference leads to, as JSON Schema 2020-12 says, and the library that checks lets
    the reference win over a key both say, so that a key would be described by nothing where its own text stands
    beside a reference. The two are written as an allOf, what the key says of itself first. A value a schema only
    quotes (an enum, a const, a default, an example) is left as it is. */
export function prepared(schema: unknown): unknown {
  if (Array.isArray(schema)) {
    return schema.map(prepared);
  }
  if (!schema || typeof schema !== 'object') {
    return schema;
  }
  const pairs = Object.entries(schema).map(([key, value]): [string, unknown] => [
    key,
    QUOTED.has(key) ? value : prepared(value),
  ]);
  const ref = pairs.find(([key, value]) => key === '$ref' && typeof value === 'string');
  const beside = pairs.filter(([key]) => key !== '$ref' && !SAYS.has(key));
  const says = pairs.filter(([key]) => key === 'description' || key === 'title');
  if (!ref || (!beside.length && !says.length)) {
    return Object.fromEntries(pairs);
  }
  return {
    ...Object.fromEntries(pairs.filter(([key]) => SAYS.has(key))),
    allOf: [Object.fromEntries([...says, ...beside]), { $ref: ref[1] }],
  };
}

const kept = new WeakMap<readonly object[], Map<string, DataSchemas | undefined>>();

/** The schema a file is held to, by its address, among the copies of the schemas: the same answer for the same
    ending, so that the one who checks knows it again; undefined for a file of no language of ADP. */
export function heldTo(address: string, schemas: readonly object[]): DataSchemas | undefined {
  const ending = address.slice(address.lastIndexOf('.')).toLowerCase();
  const held = HELD[ending];
  if (!held) {
    return undefined;
  }
  const answers = kept.get(schemas) ?? new Map<string, DataSchemas | undefined>();
  kept.set(schemas, answers);
  if (!answers.has(ending)) {
    const schema = ofLanguage(schemas, held.language);
    answers.set(
      ending,
      schema && {
        schema: heldAs(held.language),
        all: [
          { $id: heldAs(held.language), $ref: `${idOf(schema)}#/$defs/${held.is}` },
          ...withReferred(schema, schemas).map(one => prepared(one) as object),
        ],
      },
    );
  }
  return answers.get(ending);
}

/** What a text calls its schema: the value of the key `$schema` near its start; undefined where it names none. */
export const schemaNamed = (text: string): string | undefined =>
  /"\$schema"\s*:\s*"([^"\\]+)"/.exec(text.slice(0, 4000))?.[1];

/** Whether a text says itself that it is of one of ADP's languages: by its schema, or by the key each begins with. */
export const saysItsLanguage = (text: string): boolean =>
  /"(?:\$schema|language|disl|did|desl|ded|fbl)"\s*:/.test(text.slice(0, 4000));
