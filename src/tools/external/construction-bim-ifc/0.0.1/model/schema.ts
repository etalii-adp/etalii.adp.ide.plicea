/* What an IFC file may say: the entities, what each inherits, and its attributes in the order a STEP file gives them.
   The names come from schema-names.ts, one entity a line:

     -Wall<BuildingElement PredefinedType:e? =Dim

   a dash marks an abstract entity, what follows < is the entity it inherits from, and each attribute has its kind: s a
   text, r a real, i a whole number, b a switch, l a switch that may be unknown, e a word of a list, x bytes, >Name
   another entity, v a value that says its type, m a value or another entity. A star after it is a list (two are a list
   of lists), and ? one that may be left out. What follows = is worked out by the format itself, and a STEP file writes
   a star for it. The lines of IFC2x3 and IFC4x3 give all attributes of an entity, inherited ones included, or /8 where
   it has the first eight of IFC4's. */
import { IFC2X3 } from './names-ifc2x3';
import { IFC4, IFC4X3, VALUE_TYPES } from './schema-names';

export type SchemaName = 'IFC2X3' | 'IFC4' | 'IFC4X3';
export interface Attribute {
  readonly name: string;
  /** s, r, i, b, l, e, x, v, m, or > for another entity; empty where the schema does not say */
  readonly kind: string;
  /** the entity of an attribute of kind > */
  readonly entity?: string;
  /** how many lists are around a value of it */
  readonly lists: number;
  readonly optional: boolean;
}
interface Described {
  readonly name: string;
  readonly parent?: string;
  readonly abstract: boolean;
  readonly own: readonly Attribute[];
  readonly derived: readonly string[];
  /** where the attributes are given in full, or as so many of IFC4's */
  readonly full?: boolean;
  readonly first?: number;
}

const PREFIX = 'Ifc';
const attributeSaid = (said: string): Attribute => {
  const colon = said.indexOf(':');
  const optional = said.endsWith('?');
  const code = said.slice(colon + 1, optional ? -1 : undefined);
  const stars = code.indexOf('*');
  const kind = stars < 0 ? code : code.slice(0, stars);
  return {
    name: said.slice(0, colon),
    kind: kind[0] ?? '',
    ...(kind.startsWith('>') ? { entity: PREFIX + kind.slice(1) } : {}),
    lists: code.length - kind.length,
    optional,
  };
};
function entityOf(line: string, full: boolean): Described {
  const [head = '', ...rest] = line.split(' ');
  const abstract = head.startsWith('-');
  const [name = '', parent] = (abstract ? head.slice(1) : head).split('<');
  const count = rest[0]?.startsWith('/') ? Number(rest[0].slice(1)) : undefined;
  return {
    name: PREFIX + name,
    ...(parent ? { parent: PREFIX + parent } : {}),
    abstract,
    own: count === undefined ? rest.filter(one => !one.startsWith('=')).map(attributeSaid) : [],
    derived:
      rest
        .find(one => one.startsWith('='))
        ?.slice(1)
        .split(',') ?? [],
    ...(full && count === undefined ? { full } : {}),
    ...(count === undefined ? {} : { first: count }),
  };
}
const read = (lines: string, full: boolean): Map<string, Described> =>
  new Map(
    lines
      .trim()
      .split('\n')
      .map(line => entityOf(line, full))
      .map(one => [one.name, one]),
  );

let base: Map<string, Described> | undefined;
const four = (): Map<string, Described> => (base ??= read(IFC4, false));

/** The entities of one version of IFC. */
export class Schema {
  private readonly own: Map<string, Described>;
  private readonly known = new Map<string, readonly Attribute[] | undefined>();
  private readonly kinds = new Map<string, boolean>();
  private byUpper: Map<string, string> | undefined;
  readonly name: SchemaName;

  constructor(name: SchemaName) {
    this.name = name;
    this.own = name === 'IFC4' ? new Map<string, Described>() : read(name === 'IFC2X3' ? IFC2X3 : IFC4X3, true);
  }
  /** The name of an entity as the schema writes it, of a name in capitals or not; the name itself where it is unknown. */
  named(said: string): string {
    this.byUpper ??= new Map([...four().keys(), ...this.own.keys()].map(name => [name.toUpperCase(), name]));
    return this.byUpper.get(said.toUpperCase()) ?? said;
  }
  has(type: string): boolean {
    return this.own.has(type) || four().has(type);
  }
  isAbstract(type: string): boolean {
    return (this.own.get(type) ?? four().get(type))?.abstract ?? false;
  }
  private parentOf(type: string): string | undefined {
    return four().get(type)?.parent ?? this.own.get(type)?.parent;
  }
  /** Whether an entity is of a kind, itself or by what it inherits from. */
  is(type: string, kind: string): boolean {
    const key = `${type} ${kind}`;
    const known = this.kinds.get(key);
    if (known !== undefined) {
      return known;
    }
    let found = false;
    for (let at: string | undefined = type; at && !found; at = this.parentOf(at)) {
      found = at === kind;
    }
    this.kinds.set(key, found);
    return found;
  }
  /** The attributes of an entity, inherited ones first; nothing where the entity is unknown. */
  attributes(type: string): readonly Attribute[] | undefined {
    if (!this.known.has(type)) {
      this.known.set(type, this.attributesOf(type));
    }
    return this.known.get(type);
  }
  attribute(type: string, name: string): Attribute | undefined {
    return this.attributes(type)?.find(one => one.name === name);
  }
  private attributesOf(type: string): readonly Attribute[] | undefined {
    const own = this.own.get(type);
    if (own?.full) {
      return own.own;
    }
    const all: Attribute[] = [];
    if (!four().has(type)) {
      return undefined;
    }
    for (let at: string | undefined = type; at; at = four().get(at)?.parent) {
      all.unshift(...(four().get(at)?.own ?? []));
    }
    return own?.first === undefined ? all : all.slice(0, own.first);
  }
  /** Whether a STEP file writes a star for an attribute, since the format works it out. */
  isDerived(type: string, attribute: string): boolean {
    for (let at: string | undefined = type; at; at = this.parentOf(at)) {
      if (four().get(at)?.derived.includes(attribute)) {
        return true;
      }
    }
    return false;
  }
}

const schemas = new Map<SchemaName, Schema>();
/** The entities of a version, read once. */
export function schemaOf(name: SchemaName): Schema {
  const known = schemas.get(name);
  if (known) {
    return known;
  }
  const made = new Schema(name);
  schemas.set(name, made);
  return made;
}
/** The version a file says it is of: IFC2X3, IFC4 with its additions, or IFC4X3 with its. */
export function schemaSaid(said: string): SchemaName | undefined {
  const name = said.toUpperCase();
  return name.startsWith('IFC2X3')
    ? 'IFC2X3'
    : name.startsWith('IFC4X')
      ? 'IFC4X3'
      : name.startsWith('IFC4')
        ? 'IFC4'
        : undefined;
}

let values: Map<string, { kind: string; name: string }> | undefined;
const valueTypes = (): Map<string, { kind: string; name: string }> =>
  (values ??= new Map(
    VALUE_TYPES.trim()
      .split('\n')
      .flatMap(line => {
        const [kind = '', ...names] = line.split(' ');
        return names.map((name): [string, { kind: string; name: string }] => [
          (PREFIX + name).toUpperCase(),
          { kind: kind[0] ?? '', name: PREFIX + name },
        ]);
      }),
  ));
/** The basic kind of a value type, as r for IfcLengthMeasure; nothing where it is unknown. */
export const kindOfValue = (type: string): string => valueTypes().get(type.toUpperCase())?.kind ?? '';
/** The name of a value type as the schema writes it. */
export const valueTypeNamed = (said: string): string => valueTypes().get(said.toUpperCase())?.name ?? said;
