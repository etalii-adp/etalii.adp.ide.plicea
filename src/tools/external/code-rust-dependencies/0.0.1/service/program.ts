/* The Rust of an item as one program: its crates as Cargo.toml and the place of the files say them, the modules each
   file declares, what every name in them leads to, and where the program begins, which is the main of each binary. */
import {
  withRecords,
  type Fn,
  type Import,
  type Module,
  type Param,
  type ProgramSeen,
  type SourceFile,
  type Start,
  type TypeSaid,
  type TypeSeen,
} from '../../../../libraries/library-dependencies/0.0.1/public';
import { crateNameOf, readCargoToml } from '../../../../libraries/library-rust/0.0.1/public';
import { readRust } from './read-rust';
import type { Impl, RustModule, RustDeclaration } from './parser';
import { leading } from '../../../../../core/platform/present';

/* the files that say what a program is, and those with source */
export const LOOKED = {
  manifests: ['Cargo.toml'],
  endings: ['.rs'],
  skip: ['tests', 'benches', 'examples', 'vendor'],
};
const BETWEEN = '::';

interface Crate {
  readonly name: string;
  readonly file: string;
  readonly isLibrary: boolean;
}
/* a module in its place in the program */
interface Placed {
  readonly id: string;
  readonly file: string;
  readonly said: RustModule;
  readonly within: Map<string, Placed>;
  readonly root?: Placed;
  readonly up?: Placed;
}

const snake = (name: string): string => name.replaceAll('-', '_');
const folderOf = (path: string): string => path.slice(0, path.lastIndexOf('/') + 1);
const isMain = (one: RustModule): boolean => one.functions.some(each => each.name === 'main');

/* the libraries and binaries of the packages, by what their Cargo.toml declares and by where cargo looks for them */
function cratesOf(files: readonly SourceFile[], said: ReadonlyMap<string, RustModule>): Crate[] {
  const crates: Crate[] = [];
  const add = (name: string, file: string, isLibrary: boolean): void => {
    if (said.has(file) && !crates.some(one => one.file === file)) {
      crates.push({ name, file, isLibrary });
    }
  };
  for (const { path, text } of files.filter(one => one.path.endsWith('Cargo.toml'))) {
    const read = readCargoToml(text);
    if (!read.package) {
      continue;
    }
    const folder = folderOf(path);
    const name = crateNameOf(read, path);
    for (const one of read.declared.filter(each => each.kind !== 'test' && each.path)) {
      add(one.name || name, folder + one.path, one.kind === 'lib');
    }
    add(read.declared.find(one => one.kind === 'lib')?.name ?? name, `${folder}src/lib.rs`, true);
    add(name, `${folder}src/main.rs`, false);
    for (const file of said.keys()) {
      const own = file.startsWith(`${folder}src/bin/`) ? file.slice(folder.length + 8) : '';
      const [bin] = /^[^/]+(?=\.rs$|\/main\.rs$)/.exec(own) ?? [];
      if (bin !== undefined) {
        add(bin, file, false);
      }
    }
  }
  if (!crates.length) {
    /* files without a Cargo.toml, as a script is */
    for (const [file, one] of said) {
      if (isMain(one) || file.endsWith('lib.rs')) {
        add(file.replace(/^.*\/|\.rs$/g, ''), file, !isMain(one));
      }
    }
  }
  return crates;
}

/* the modules of a crate, from its first file on, by what each declares */
function placed(crate: Crate, id: string, said: ReadonlyMap<string, RustModule>, notes: Set<string>): Placed[] {
  const all: Placed[] = [];
  const put = (one: Omit<Placed, 'within'>, folder: string): Placed => {
    const own: Placed = { ...one, within: new Map() };
    all.push(own);
    const beneath = { root: own.root ?? own, up: own };
    for (const inline of own.said.inline) {
      const next = { ...beneath, id: own.id + BETWEEN + inline.name, file: own.file, said: inline };
      own.within.set(inline.name, put(next, `${folder}${inline.name}/`));
    }
    for (const name of own.said.declared) {
      const file = [`${folder}${name}.rs`, `${folder}${name}/mod.rs`].find(path => said.has(path));
      const read = file === undefined ? undefined : said.get(file);
      if (file !== undefined && read) {
        const next = { ...beneath, id: own.id + BETWEEN + name, file, said: read };
        own.within.set(name, put(next, `${folder}${name}/`));
        notes.delete(file);
      }
    }
    return own;
  };
  const first = said.get(crate.file);
  if (first) {
    put({ id, file: crate.file, said: first }, folderOf(crate.file));
    notes.delete(crate.file);
  }
  return all;
}

/* ---- names ---------------------------------------------------------------------------------------------------------- */

/* the whole name of a type, as another module says it */
function absolute(from: Placed, { at, type }: { at: Placed; type: RustDeclaration }): string {
  const root = at.root ?? at;
  const path = at.id.slice(root.id.length) + BETWEEN + type.name;
  return (root === (from.root ?? from) ? 'crate' : root.id) + path;
}

class Names {
  private readonly libraries: ReadonlyMap<string, Placed>;

  constructor(libraries: ReadonlyMap<string, Placed>) {
    this.libraries = libraries;
  }
  /* what a path leads to: a module, or something in one */
  leads(from: Placed, path: readonly string[]): { module: Placed; what?: string } | undefined {
    const [first, ...rest] = leading(path, 1);
    let at = this.first(from, first);
    for (const [index, name] of rest.entries()) {
      const next = name === 'super' ? at?.up : at?.within.get(name);
      if (!next) {
        return at && index === rest.length - 1 ? { module: at, what: name } : undefined;
      }
      at = next;
    }
    return at && { module: at };
  }
  private first(from: Placed, name: string): Placed | undefined {
    return name === 'crate'
      ? (from.root ?? from)
      : name === 'self'
        ? from
        : name === 'super'
          ? from.up
          : (from.within.get(name) ?? this.libraries.get(name));
  }
  importsOf(one: Placed): { imports: Import[]; all: string[] } {
    const imports = new Map<string, Import>();
    const all: string[] = [];
    const lead = (name: string, module: Placed): void => {
      if (!imports.has(name)) {
        imports.set(name, { name, from: module.id, module: module.id, typed: true });
      }
    };
    for (const use of one.said.uses) {
      const to = this.leads(one, use.path);
      if (use.all) {
        if (to && to.what === undefined) {
          all.push(to.module.id);
        }
      } else if (use.name !== '_') {
        imports.set(use.name, {
          name: use.name,
          ...(to
            ? { from: to.module.id, module: to.module.id, ...(to.what === undefined ? {} : { what: to.what }) }
            : { from: use.path.slice(0, -1).join('.'), what: use.path.at(-1) ?? use.name }),
          typed: true,
        });
      }
    }
    lead('crate', one.root ?? one);
    lead('self', one);
    if (one.up) {
      lead('super', one.up);
    }
    one.within.forEach((module, name) => {
      lead(name, module);
    });
    this.libraries.forEach((module, name) => {
      lead(name, module);
    });
    return { imports: [...imports.values()], all };
  }
  /* what a type is where it is taken by a name for it, as Millicents of u64 */
  settled(from: Placed, said: TypeSaid): TypeSaid {
    if (said.name === undefined || said.value || this.typeOf(from, said.name)) {
      return said;
    }
    const path = said.name.split(BETWEEN);
    const use = from.said.uses.find(one => one.name === path[0] && !one.all);
    const to = this.leads(from, use ? [...use.path, ...path.slice(1)] : path);
    const alias = to?.what === undefined ? undefined : to.module.said.aliases.get(to.what);
    if (!to || !alias || to.module === from) {
      return said;
    }
    const own = alias.name === undefined ? undefined : this.typeOf(to.module, alias.name);
    const { many = alias.many, optional = alias.optional } = said;
    return {
      ...alias,
      ...(own ? { name: absolute(from, own) } : {}),
      ...(many ? { many } : {}),
      ...(optional ? { optional } : {}),
    };
  }
  /* the type a name says in a module, and the module it is in */
  typeOf(
    from: Placed,
    name: string,
    seen: ReadonlySet<Placed> = new Set(),
  ): { at: Placed; type: RustDeclaration } | undefined {
    const path = name.split(BETWEEN);
    const own = path.length === 1 ? from.said.types.find(one => one.name === name) : undefined;
    if (own) {
      return { at: from, type: own };
    }
    if (seen.has(from)) {
      return undefined;
    }
    const before = new Set([...seen, from]);
    const [first, ...rest] = path;
    const use = from.said.uses.find(one => one.name === first && !one.all);
    const to = this.leads(from, use ? [...use.path, ...rest] : path);
    if (to?.what !== undefined && (to.module !== from || path.length > 1 || use)) {
      const found = this.typeOf(to.module, to.what, to.module === from ? seen : before);
      if (found) {
        return found;
      }
    }
    for (const every of rest.length ? [] : from.said.uses.filter(one => one.all)) {
      const there = this.leads(from, every.path);
      const found = there?.what === undefined && there ? this.typeOf(there.module, name, before) : undefined;
      if (found) {
        return found;
      }
    }
    return undefined;
  }
}

/* ---- types ----------------------------------------------------------------------------------------------------------- */

/* what an object of a type is made by: new, or another function of it that answers one, or its fields as they are */
function makerOf({ name, tuple, fields }: RustDeclaration, functions: readonly Fn[]): Fn | undefined {
  const own = functions.filter(one => one.shared && one.gives?.name === name && !one.gives.many);
  const params = fields.map((one): Param => ({ ...one, kept: true }));
  return tuple
    ? { name, params, body: [] }
    : (own.find(one => one.name === 'new') ?? own.at(0) ?? (params.length ? { name, params, body: [] } : undefined));
}
const DEFAULT = 'default';
function defaultOf({ name, line }: RustDeclaration): Fn {
  const of = { is: 'object', type: 'Self', entries: [], code: `${name}::default()`, line } as const;
  return { name: DEFAULT, params: [], shared: true, gives: { text: name, name }, body: [{ is: 'give', of }], line };
}

/** The program of the files. */
export function programOf(files: readonly SourceFile[]): ProgramSeen {
  const sources = files.filter(one => one.path.endsWith('.rs'));
  const read = new Map(sources.map(one => [one.path, readRust(one.text)]));
  const said = new Map([...read].map(([path, one]) => [path, one.module]));
  const crates = cratesOf(files, said);
  const unused = new Set(said.keys());
  const libraries = new Map<string, Placed>();
  const all: Placed[] = [];
  const begins: Array<{ readonly crate: Crate; readonly at: Placed }> = [];
  for (const crate of [...crates].sort((a, b) => Number(b.isLibrary) - Number(a.isLibrary))) {
    const name = snake(crate.name);
    const modules = placed(crate, libraries.has(name) ? `${name}${BETWEEN}main` : name, said, unused);
    all.push(...modules);
    const [first] = leading(modules, 1);
    if (crate.isLibrary) {
      libraries.set(name, first);
    } else if (isMain(first.said)) {
      begins.push({ crate, at: first });
    }
  }
  const names = new Names(libraries);

  /* the functions of a type are written beside it, or anywhere in its crate */
  const functions = new Map<RustDeclaration, Fn[]>();
  const traits = new Map<RustDeclaration, Set<string>>();
  const having = (one: Placed, { of, trait, functions: own }: Impl): void => {
    const to = names.typeOf(one, of);
    if (!to) {
      return;
    }
    functions.set(to.type, [...(functions.get(to.type) ?? to.type.functions), ...own]);
    const answers = trait === undefined ? undefined : names.typeOf(one, trait);
    if (answers) {
      traits.set(to.type, new Set([...(traits.get(to.type) ?? []), absolute(to.at, answers)]));
    }
  };
  all.forEach(one => {
    one.said.impls.forEach(each => {
      having(one, each);
    });
  });

  const settled = <T extends { readonly type?: TypeSaid }>(from: Placed, one: T): T =>
    one.type ? { ...one, type: names.settled(from, one.type) } : one;
  const functionOf = (from: Placed, one: Fn): Fn => ({ ...one, params: one.params.map(each => settled(from, each)) });
  const typeOf = (from: Placed, said: RustDeclaration): TypeSeen => {
    const type = { ...said, fields: said.fields.map(one => settled(from, one)) };
    const written = (functions.get(said) ?? said.functions).map(one => functionOf(from, one));
    const own =
      type.derives.includes('Default') && !written.some(one => one.name === DEFAULT)
        ? [...written, defaultOf(type)]
        : written;
    const makes = type.form === 'struct' ? makerOf(type, own) : undefined;
    return {
      name: type.name,
      form: type.form,
      bases: [...type.bases, ...(traits.get(said) ?? [])],
      fields: type.fields,
      ...(makes ? { makes } : {}),
      functions: own,
      ...(type.form === 'enum' ? { data: true } : {}),
      line: type.line,
    };
  };
  const modules = all.map((one): Module => ({
    id: one.id,
    file: one.file,
    ...names.importsOf(one),
    types: one.said.types.map(type => typeOf(one, type)),
    functions: one.said.functions.map(each => functionOf(one, each)),
    body: one.said.body,
  }));
  return {
    modules: withRecords(modules, {
      /* what has a trait of the program answers for it, and what has no function of its own only holds what it is given */
      saidOf: (_, { form, bases, functions: own }) =>
        form !== 'struct' || bases.length ? undefined : own.some(one => !one.shared) ? 'works' : 'values',
      holds: type => type.fields,
    }),
    starts: begins.map(({ crate, at }): Start => ({ module: at.id, call: 'main', label: crate.name })),
    notes: [...read].flatMap(([file, { notes }]) => (unused.has(file) ? [] : notes.map(one => ({ ...one, file })))),
    files: sources.length,
  };
}
