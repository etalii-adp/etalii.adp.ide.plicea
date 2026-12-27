/* Which types of a program only hold values, so that nothing is put together with them: a reading, a bill, a period. */
import type { Field, Module, Param, TypeSaid, TypeSeen } from './program';

/* what the reader of a language says of a type: that it holds values whoever takes it, that it does something with them
   as well and is taken for that by what is no record, or nothing, where it is no record */
export type RecordSaid = 'values' | 'works';
export interface RecordWords {
  readonly saidOf: (module: Module, type: TypeSeen) => RecordSaid | undefined;
  /* what it holds */
  readonly holds: (type: TypeSeen) => ReadonlyArray<Pick<Param | Field, 'type'>>;
  /* a value by its type, beside those the reader says are one */
  readonly isValue?: (module: Module, type: TypeSaid | undefined) => boolean;
}

/** The modules with every record of values said to be data. A record is one while all it holds are values or other
    records; one that works with them is none where something that is no record takes it, as what a program writes with. */
export function withRecords(modules: readonly Module[], words: RecordWords): Module[] {
  const said = new Map<TypeSeen, RecordSaid | undefined>();
  const own = new Map<string, TypeSeen>();
  const moduleBy = new Map(modules.map(one => [one.id, one]));
  for (const module of modules) {
    for (const type of module.types) {
      own.set(`${module.id}\n${type.name}`, type);
      said.set(type, type.data ? 'values' : words.saidOf(module, type));
    }
  }
  const data = new Set([...said].flatMap(([type, one]) => (one ? [type] : [])));
  const typeOf = (module: Module, name: string | undefined): TypeSeen | undefined => {
    const [first = '', ...rest] = (name ?? '').split(/\.|::/);
    const from = module.imports.find(one => one.name === first);
    if (!from) {
      return rest.length ? undefined : own.get(`${module.id}\n${first}`);
    }
    const there = from.module === undefined ? undefined : moduleBy.get(from.module);
    const next = [...(from.what === undefined ? [] : [from.what]), ...rest];
    return there && next.length && there !== module ? typeOf(there, next.join('.')) : undefined;
  };
  for (let before = -1; before !== data.size;) {
    before = data.size;
    for (const module of modules) {
      for (const type of module.types) {
        const isPlain = ({ type: of }: Pick<Param | Field, 'type'>): boolean => {
          const held = typeOf(module, of?.name);
          return !!of?.value || (held ? data.has(held) : !!words.isValue?.(module, of));
        };
        if (data.has(type) && !type.data && !words.holds(type).every(isPlain)) {
          data.delete(type);
        }
        if (!data.has(type)) {
          for (const one of [...words.holds(type), ...(type.makes?.params ?? [])]) {
            const held = typeOf(module, one.type?.name);
            if (held && said.get(held) === 'works') {
              data.delete(held);
            }
          }
        }
      }
    }
  }
  return modules.map(one => ({
    ...one,
    types: one.types.map(type => (data.has(type) ? { ...type, data: true } : type)),
  }));
}
