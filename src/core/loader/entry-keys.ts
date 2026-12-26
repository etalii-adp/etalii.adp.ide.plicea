/* The keys a kind lets the entry of one of its files carry beside the common ones (etalii.adp spec 117, FR-016,
   contracts/adp-entry.md): the properties of `$defs/entry` of its tool's settings-schema.json, in the order the schema
   lists them, as the version of NVG a NATO Vector Graphics file is read as. A tool names them when its set is given
   (src/core/loader/set.ts); the form on disk reads and writes them by the type of the entry's kind (settings.ts). Nothing
   here imports a tool. */

/* what a key may hold, as far as an entry's keys are checked: a text, one of some, or one of a shape */
export interface EntryKeySchema {
  readonly enum?: readonly unknown[];
  readonly const?: unknown;
  readonly type?: string;
  readonly pattern?: string;
  readonly description?: string;
  readonly title?: string;
}
export interface EntryKey {
  readonly key: string;
  readonly schema: EntryKeySchema;
}

const toolOf = (kind: string): string => kind.replace(/@.*/, '');

/* the settings schemas of the sets of tools that hold now, each set's as one list: the tools give them (src/core/loader/set.ts,
   provideTools), as a project with versions of tools of its own has others */
let source: () => ReadonlyArray<readonly object[]> = () => [];
/* Sets where the keys an entry may carry come from: the schemas the tools that are here give. */
export function entryKeysFrom(schemas: () => ReadonlyArray<readonly object[]>): void {
  source = schemas;
}
/* The kinds the tools that hold now know, by what each is called (its type after adp/, without a version): the tools
   give them beside their schemas. Until they are given every kind counts as known, so that a reader that was given no
   tools refuses a key it cannot place, as it always did. */
let known: (() => Pick<ReadonlySet<string>, 'has'>) | undefined;
/* Sets where the names of the kinds that the tools here know come from. */
export function kindsKnownFrom(called: () => Pick<ReadonlySet<string>, 'has'>): void {
  known = called;
}
/* Whether a tool here knows the kind an entry names. The entry of a kind no tool knows keeps the keys it carries as
   they are (settings.ts): they are its tool's, which is not here to say what they may hold, and the file they are in
   holds the entries of other tools as well (Peter, 2026-12-20). */
export function kindKnown(kind: string | undefined): boolean {
  if (!kind || !known) {
    return true;
  }
  return known().has(toolOf(kind).replace(/^adp\//, ''));
}

/* the keys of each kind of one set's schemas, by its type without a version, as adp/data-gis-nvg: made once a set */
const made = new WeakMap<readonly object[], ReadonlyMap<string, readonly EntryKey[]>>();
function keysIn(schemas: readonly object[]): ReadonlyMap<string, readonly EntryKey[]> {
  let keys = made.get(schemas);
  if (!keys) {
    const found = new Map<string, readonly EntryKey[]>();
    for (const schema of schemas) {
      const { properties, $defs } = schema as {
        properties?: { kind?: { const?: unknown } };
        $defs?: { entry?: { properties?: Record<string, EntryKeySchema> } };
      };
      const kind = properties?.kind?.const;
      const entry = $defs?.entry?.properties;
      if (typeof kind === 'string' && entry && typeof entry === 'object') {
        found.set(
          toolOf(kind),
          Object.entries(entry).map(([key, one]) => ({ key, schema: one })),
        );
      }
    }
    keys = found;
    made.set(schemas, keys);
  }
  return keys;
}

/* the keys the entries of a kind may carry, in their order; none for a kind that names none */
export function entryKeysOf(kind: string | undefined): readonly EntryKey[] {
  if (!kind) {
    return [];
  }
  const tool = toolOf(kind);
  for (const schemas of source()) {
    const keys = keysIn(schemas).get(tool);
    if (keys) {
      return keys;
    }
  }
  return [];
}

/* the values a key may take where it is one of some: its enum, or its const */
export const choicesOf = (schema: EntryKeySchema): readonly string[] =>
  (schema.enum ?? (schema.const !== undefined ? [schema.const] : [])).map(String);

/* what is wrong with the value of a key, in words; nothing where its schema allows it */
export function entryValueFault(schema: EntryKeySchema, value: string): string | undefined {
  const choices = choicesOf(schema);
  if (choices.length && !choices.includes(value)) {
    return `is "${value}", and is one of ${choices.join(', ')}`;
  }
  if (schema.pattern && !new RegExp(schema.pattern, 'u').test(value)) {
    return `is "${value}", which is not of the shape ${schema.pattern}`;
  }
  return undefined;
}
