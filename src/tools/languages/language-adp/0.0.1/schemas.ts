/* Which schema an .adp file is held to (etalii.adp spec 126, FR-020): that of the settings of the kind its `kind`
   names, with every schema that one refers to, as the tools the project runs say them (each tool's
   settings-schema.json). A person's own .user.adp, which names no kind, is held to what the common schema says of it.
   A file that names no kind, or one no tool here has, is held to nothing and gets no help: some tools keep a file of
   another form under the same ending. Nothing here reads a file or a disk. */
import type { DataSchemas } from '../../../libraries/library-language-data/0.0.1/public';
import { nth } from '../../../../core/platform/present';
import { ignored } from '../../../../core/log';

/* the type of a kind without its version, as adp/knowledge-timeline */
const toolOf = (kind: string): string => {
  const at = kind.indexOf('@');
  return at < 0 ? kind : kind.slice(0, at);
};

/** The kind an .adp names: the value of the key `kind` at the start of a line, without its quotes; undefined where it
    names none. */
export function kindNamed(text: string): string | undefined {
  for (const line of text.split('\n')) {
    if (!line.startsWith('kind:')) {
      continue;
    }
    const said = nth(line.slice('kind:'.length).split(' #'), 0).trim();
    const bare = (said.startsWith('"') && said.endsWith('"')) || (said.startsWith("'") && said.endsWith("'"));
    const kind = bare ? said.slice(1, -1) : said;
    return kind || undefined;
  }
  return undefined;
}

/* A schema as the data languages hold a text to it. Two things differ from how it is written:
   - The shape a schema gives an id is left out: Plicea takes any id an element carries, so an id of another shape is
     no finding (src/core/service/workspace/checks/settings-checks.ts says the same of its own check).
   - What stands beside a $ref holds as well as what the reference leads to, as JSON Schema 2020-12 says; the library
     that checks lets the reference win over a key both say, so the two are written as an allOf. */
const ID_SHAPE = '^[0-9a-z]{25}$';
const SAYS = new Set(['description', 'title', '$id', '$schema', '$defs', '$comment']);
function prepared(schema: unknown): unknown {
  if (Array.isArray(schema)) {
    return schema.map(prepared);
  }
  if (!schema || typeof schema !== 'object') {
    return schema;
  }
  const pairs = Object.entries(schema)
    .filter(([key, value]) => !(key === 'pattern' && value === ID_SHAPE))
    .map(([key, value]): [string, unknown] => [key, prepared(value)]);
  const ref = pairs.find(([key]) => key === '$ref');
  const beside = pairs.filter(([key]) => key !== '$ref' && !SAYS.has(key));
  if (!ref || !beside.length) {
    return Object.fromEntries(pairs);
  }
  /* what the key says of itself comes first, so that it is what describes the key, before what the reference says */
  const says = pairs.filter(([key]) => key === 'description' || key === 'title');
  return {
    ...Object.fromEntries(pairs.filter(([key]) => SAYS.has(key))),
    allOf: [Object.fromEntries([...says, ...beside]), { $ref: ref[1] }],
  };
}

/* the schemas another one refers to, by their $id */
function referred(schema: unknown, from: string, into: Set<string>): void {
  if (Array.isArray(schema)) {
    for (const one of schema) {
      referred(one, from, into);
    }
  } else if (schema && typeof schema === 'object') {
    for (const [key, value] of Object.entries(schema)) {
      if (key === '$ref' && typeof value === 'string') {
        try {
          const whole = new URL(value, from);
          whole.hash = '';
          into.add(whole.href);
        } catch (error) {
          /* a reference that is no address leads nowhere */ ignored('language-adp/schemas')(error);
        }
      } else {
        referred(value, from, into);
      }
    }
  }
}

const idOf = (schema: object): string | undefined => {
  const { $id } = schema as { $id?: unknown };
  return typeof $id === 'string' ? $id : undefined;
};

/* a schema with every schema it refers to, itself first */
function closure(first: object, byId: ReadonlyMap<string, object>): object[] {
  const taken = new Map<string, object>();
  const next = [first];
  while (next.length) {
    const one = next.pop() as object;
    const id = idOf(one);
    if (!id || taken.has(id)) {
      continue;
    }
    taken.set(id, one);
    const refs = new Set<string>();
    referred(one, id, refs);
    for (const ref of refs) {
      const other = byId.get(ref);
      if (other) {
        next.push(other);
      }
    }
  }
  return [...taken.values()].map(one => prepared(one) as object);
}

/* the schema of a person's own .user.adp: what the common schema says of it, under an address of its own */
const USER = 'https://plicea.net/tools/adp/user-settings-schema.json';
const COMMON_ENDS = '/tools-settings-common-schema.json';

/* what was made of the schemas of a set of tools, by its first schema: the same objects are handed in for as long as
   the tools are the same */
interface Made {
  readonly count: number;
  readonly byId: ReadonlyMap<string, object>;
  readonly byTool: ReadonlyMap<string, object>;
  readonly given: Map<string, DataSchemas | undefined>;
}
const made = new WeakMap<object, Made>();
function madeOf(schemas: readonly object[]): Made | undefined {
  const first = schemas[0];
  if (!first) {
    return undefined;
  }
  let one = made.get(first);
  if (one?.count !== schemas.length) {
    const byId = new Map<string, object>();
    const byTool = new Map<string, object>();
    for (const schema of schemas) {
      const id = idOf(schema);
      if (!id || byId.has(id)) {
        continue;
      }
      byId.set(id, schema);
      const kind = (schema as { properties?: { kind?: { const?: unknown } } }).properties?.kind?.const;
      if (typeof kind === 'string') {
        byTool.set(toolOf(kind), schema);
      }
    }
    one = { count: schemas.length, byId, byTool, given: new Map() };
    made.set(first, one);
  }
  return one;
}

/** The schema an .adp is held to, by its address and its text, of the schemas of the tools' settings; undefined where
    it is held to none. */
export function schemasOf(address: string, text: string, schemas: readonly object[]): DataSchemas | undefined {
  const all = madeOf(schemas);
  if (!all) {
    return undefined;
  }
  const own = address.endsWith('.user.adp') && (address === '.user.adp' || address.endsWith('/.user.adp'));
  const kind = own ? undefined : kindNamed(text);
  const key = own ? USER : kind === undefined ? undefined : toolOf(kind);
  if (key === undefined) {
    return undefined;
  }
  if (!all.given.has(key)) {
    let given: DataSchemas | undefined;
    if (own) {
      const common = [...all.byId].find(([id]) => id.endsWith(COMMON_ENDS));
      given = common && {
        schema: USER,
        all: [{ $id: USER, $ref: `${common[0]}#/$defs/userSettings` }, ...closure(common[1], all.byId)],
      };
    } else {
      const schema = all.byTool.get(key);
      const id = schema && idOf(schema);
      given = schema && id ? { schema: id, all: closure(schema, all.byId) } : undefined;
    }
    all.given.set(key, given);
  }
  return all.given.get(key);
}
