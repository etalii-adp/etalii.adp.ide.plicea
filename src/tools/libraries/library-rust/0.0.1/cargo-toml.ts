/* A Cargo.toml as cargo reads it (https://doc.rust-lang.org/cargo/reference/manifest.html), read with where each part is
   written, so that what is wrong is said on its line: the package, the workspace with the folders of its crates and what
   they inherit of it, the dependencies of every use, the features and the targets it declares. It is changed as
   cargo add and a person change it, by splices of library-toml, so that nothing but the change shows in a diff. */
import {
  booleanOf,
  nodeOf,
  placeIn,
  readToml,
  stringOf,
  stringsOf,
  tomlText,
  tomlTexts,
  withListed,
  withoutPath,
  withoutText,
  withValue,
  type TomlNode,
} from '../../library-toml/0.0.1/public';

/** The document of a Cargo.toml as the Rust tools read it: the text of the file. */
export interface CargoBox {
  text: string;
}
/** Something wrong with the file, on the line and column it is written on, from 1. */
export interface CargoFinding {
  readonly severity: 'error' | 'warning';
  readonly message: string;
  readonly line: number;
  readonly column: number;
}

/** The fields of a package a designer and the agent set, as the file calls them. */
export const FIELDS = ['name', 'version', 'edition', 'rust-version', 'description', 'license', 'repository'] as const;
export type CargoField = (typeof FIELDS)[number];
/** Those a workspace gives its crates (workspace.package): every one but the name. */
export const SHARED_FIELDS = FIELDS.filter(one => one !== 'name');
/** The editions of Rust, the latest first (https://doc.rust-lang.org/edition-guide). */
export const EDITIONS = ['2024', '2021', '2018', '2015'] as const;
/** The dependency resolvers of a workspace, the latest first. */
export const RESOLVERS = ['3', '2', '1'] as const;

/** What the package or the workspace says of its fields: the value of each it has. */
export type CargoFields = Readonly<Partial<Record<CargoField, string>>>;

/** What a dependency is needed for: to run, to test, or to build. */
export const USES = ['run', 'test', 'build'] as const;
export type CargoUse = (typeof USES)[number];
const TABLES: Readonly<Record<CargoUse, string>> = {
  run: 'dependencies',
  test: 'dev-dependencies',
  build: 'build-dependencies',
};
/** A crate the package depends on. */
export interface CargoDependency {
  readonly name: string;
  readonly use: CargoUse;
  /* the platform it is needed on alone (target.'cfg(windows)'), where it is one of a platform */
  readonly platform?: string;
  /* where it comes from: the versions that fit, a folder, a git repository, or the workspace's own dependencies */
  readonly version: string;
  readonly path: string;
  readonly git: string;
  readonly inherited: boolean;
  readonly optional: boolean;
  readonly features: readonly string[];
  readonly line: number;
}
/** A feature of the package, with what it turns on. */
export interface CargoFeature {
  readonly name: string;
  readonly enables: readonly string[];
  readonly line: number;
}
/** A target the file declares ([lib], [[bin]], [[test]]), beside those cargo finds by their files. */
export interface CargoDeclared {
  readonly kind: 'lib' | 'bin' | 'test';
  readonly name: string;
  readonly path: string;
}
/** A folder of the workspace's crates, as written: a path, which may hold a * for every folder there. */
export interface CargoMember {
  readonly path: string;
  readonly line: number;
}
export interface CargoWorkspace {
  readonly members: readonly CargoMember[];
  readonly exclude: readonly string[];
  readonly resolver: string;
  readonly fields: CargoFields;
  readonly dependencies: readonly CargoDependency[];
}
export interface CargoPackage {
  readonly fields: CargoFields;
  /* the fields it takes from its workspace (version.workspace = true) */
  readonly inherited: readonly CargoField[];
}
/** What a Cargo.toml holds. */
export interface CargoToml {
  /* whether it was read as TOML; nothing else holds where it was not */
  readonly read: boolean;
  readonly package?: CargoPackage;
  readonly workspace?: CargoWorkspace;
  readonly dependencies: readonly CargoDependency[];
  readonly features: readonly CargoFeature[];
  readonly declared: readonly CargoDeclared[];
  readonly findings: readonly CargoFinding[];
}

/* the names cargo takes for a package and for a feature */
const CRATE_NAME = /^[\p{XID_Start}_][\p{XID_Continue}-]*$/u;
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
/* a requirement of versions, as ^1.2, >=1, <2, 1.* or * */
const PART =
  '(?:\\^|~|=|>=?|<=?)?\\s*(?:\\d+(?:\\.(?:\\d+|\\*|x))?(?:\\.(?:\\d+|\\*|x))?(?:-[0-9A-Za-z.-]+)?(?:\\+[0-9A-Za-z.-]+)?|\\*)';
const REQUIREMENT = new RegExp(`^\\s*${PART}(?:\\s*,\\s*${PART})*\\s*,?\\s*$`);
const RUST_VERSION = /^\d+\.\d+(?:\.\d+)?$/;

/* reads the parts of a file, and keeps what is wrong with them */
class Manifest {
  readonly findings: CargoFinding[] = [];
  private readonly text: string;
  private readonly root: TomlNode;
  constructor(text: string, root: TomlNode) {
    this.text = text;
    this.root = root;
  }

  parts(): Omit<CargoToml, 'read' | 'findings'> {
    const packaged = nodeOf(this.root, ['package']);
    const shared = nodeOf(this.root, ['workspace']);
    const workspace = shared ? this.workspace(shared) : undefined;
    const own = packaged ? this.package(packaged, workspace) : undefined;
    const dependencies = this.dependencies(this.root);
    for (const [platform, node] of nodeOf(this.root, ['target'])?.children ?? []) {
      dependencies.push(...this.dependencies(node, platform));
    }
    const features = this.features(dependencies);
    if (!packaged && !shared) {
      this.say('error', 'It has neither a [package] nor a [workspace], and cargo reads only a file with one of them.');
    }
    if (!packaged && shared) {
      for (const key of [...Object.values(TABLES), 'features', 'lib', 'bin', 'test', 'target']) {
        const node = this.root.children.get(key);
        if (node) {
          this.say('error', `A workspace without a [package] has no ${key}: they belong to its crates.`, node);
        }
      }
      if (workspace && !workspace.resolver) {
        this.say(
          'warning',
          'The workspace names no resolver, so cargo takes the oldest one: set resolver to "3", or "2" for an edition before 2024.',
          shared,
        );
      }
    }
    return {
      ...(own ? { package: own } : {}),
      ...(workspace ? { workspace } : {}),
      dependencies,
      features,
      declared: this.declared(),
    };
  }

  private say(severity: CargoFinding['severity'], message: string, node?: TomlNode): void {
    this.findings.push({ severity, message, ...placeIn(this.text, node?.offset ?? 0) });
  }
  private lineOf(node: TomlNode): number {
    return placeIn(this.text, node.offset).line;
  }

  private package(node: TomlNode, workspace?: CargoWorkspace): CargoPackage {
    const { fields, inherited } = this.fields(node);
    if (!fields.name) {
      this.say('error', 'The package has no name.', node);
    }
    if (!fields.edition && !inherited.includes('edition')) {
      this.say('warning', 'The package names no edition, so it is built as Rust 2015: set edition to "2024".', node);
    }
    /* a package at the root of a workspace takes them from the same file */
    for (const field of workspace ? inherited : []) {
      if (workspace?.fields[field] === undefined) {
        this.say('error', `It takes ${field} from the workspace, which has none.`, node.children.get(field));
      }
    }
    return { fields, inherited };
  }

  /* the fields of [package] or [workspace.package], each held to its form */
  private fields(node: TomlNode): { fields: CargoFields; inherited: CargoField[] } {
    const fields: Partial<Record<CargoField, string>> = {};
    const inherited: CargoField[] = [];
    for (const field of FIELDS) {
      const held = node.children.get(field);
      if (!held) {
        continue;
      }
      if (booleanOf(held.children.get('workspace')) && field !== 'name') {
        inherited.push(field);
        continue;
      }
      const value = stringOf(held);
      if (value === undefined) {
        this.say('error', `Its ${field} is no text.`, held);
        continue;
      }
      fields[field] = value;
      const refused = refusedField(field, value);
      if (refused) {
        this.say('error', refused, held);
      }
    }
    return { fields, inherited };
  }

  private workspace(node: TomlNode): CargoWorkspace {
    const members: CargoMember[] = [];
    const listed = node.children.get('members');
    if (listed && !listed.value?.items) {
      this.say('error', 'The members of the workspace are no list of folders.', listed);
    }
    for (const one of listed?.value?.items ?? []) {
      const place = placeIn(this.text, one.span.start);
      const path = one.kind === 'string' ? String(one.value) : '';
      if (!path.trim()) {
        this.findings.push({ severity: 'error', message: 'A member is no path of a folder.', ...place });
      } else if (members.some(other => other.path === path)) {
        this.findings.push({ severity: 'warning', message: `The member ${path} is named twice.`, ...place });
      } else {
        members.push({ path, line: place.line });
      }
    }
    const resolver = node.children.get('resolver');
    const chosen = stringOf(resolver) ?? '';
    if (resolver && !(RESOLVERS as readonly string[]).includes(chosen)) {
      this.say('error', `The resolver is one of ${RESOLVERS.map(one => `"${one}"`).join(', ')}.`, resolver);
    }
    const shared = node.children.get('package');
    return {
      members,
      exclude: stringsOf(node.children.get('exclude')) ?? [],
      resolver: chosen,
      fields: shared ? this.fields(shared).fields : {},
      dependencies: this.dependenciesIn(node.children.get('dependencies'), 'run'),
    };
  }

  private dependencies(node: TomlNode, platform?: string): CargoDependency[] {
    return USES.flatMap(use => this.dependenciesIn(node.children.get(TABLES[use]), use, platform));
  }
  private dependenciesIn(table: TomlNode | undefined, use: CargoUse, platform?: string): CargoDependency[] {
    if (table?.value && table.value.kind !== 'inline') {
      this.say('error', `Its ${TABLES[use]} are no table of crates.`, table);
      return [];
    }
    return [...(table?.children ?? [])].map(([name, node]) => this.dependency(name, node, use, platform));
  }
  private dependency(name: string, node: TomlNode, use: CargoUse, platform?: string): CargoDependency {
    const whole = stringOf(node);
    const textAt = (key: string): string => stringOf(node.children.get(key)) ?? '';
    const version = whole ?? textAt('version');
    const inherited = booleanOf(node.children.get('workspace')) ?? false;
    const [path, git] = [textAt('path'), textAt('git')];
    if (whole === undefined && node.value && node.value.kind !== 'inline') {
      this.say('error', `${name} is neither the versions that fit nor a table of where it comes from.`, node);
    } else if (!version && !path && !git && !inherited) {
      this.say(
        'error',
        `${name} says neither its versions, a path, a git repository nor that the workspace has it.`,
        node,
      );
    } else if (version && !REQUIREMENT.test(version)) {
      this.say('error', `The versions of ${name}, ${version}, are none cargo reads, as 1.2 or >=1.2, <3.`, node);
    }
    return {
      name,
      use,
      ...(platform === undefined ? {} : { platform }),
      version,
      path,
      git,
      inherited,
      optional: booleanOf(node.children.get('optional')) ?? false,
      features: stringsOf(node.children.get('features')) ?? [],
      line: this.lineOf(node),
    };
  }

  private features(dependencies: readonly CargoDependency[]): CargoFeature[] {
    const table = this.root.children.get('features');
    const found: CargoFeature[] = [];
    const names = new Set([
      ...(table?.children.keys() ?? []),
      ...dependencies.filter(one => one.optional).map(one => one.name),
    ]);
    const crates = new Set(dependencies.map(one => one.name));
    for (const [name, node] of table?.children ?? []) {
      const enables = stringsOf(node);
      if (!enables) {
        this.say('error', `The feature ${name} is no list of what it turns on.`, node);
        continue;
      }
      for (const one of enables) {
        /* dep:serde is a crate, serde/derive or serde?/derive a feature of one, else a feature of this package */
        const crate = /^dep:(.+)$/.exec(one)?.[1] ?? /^([^/?]+)\??\//.exec(one)?.[1];
        if (crate ? !crates.has(crate) : !names.has(one)) {
          this.say(
            'error',
            `The feature ${name} turns on ${one}, which is ${crate ? 'of no crate it depends on' : 'neither a feature nor an optional dependency'}.`,
            node,
          );
        }
      }
      found.push({ name, enables, line: this.lineOf(node) });
    }
    return found;
  }

  private declared(): CargoDeclared[] {
    const lib = this.root.children.get('lib');
    const several = (['bin', 'test'] as const).flatMap(kind =>
      (this.root.children.get(kind)?.tables ?? []).map(one => this.target(kind, one)),
    );
    return [...(lib ? [this.target('lib', lib)] : []), ...several];
  }
  private target(kind: CargoDeclared['kind'], node: TomlNode): CargoDeclared {
    const name = stringOf(node.children.get('name')) ?? '';
    if (!name && kind !== 'lib') {
      this.say('error', `A [[${kind}]] has no name.`, node);
    }
    return { kind, name, path: cratePathOf(stringOf(node.children.get('path')) ?? '') };
  }
}

/* why a field cannot have a value; nothing where it can */
function refusedField(field: CargoField, value: string): string | undefined {
  if (field === 'name' && !CRATE_NAME.test(value)) {
    return `cargo takes no package called ${value || 'nothing'}: a name holds letters, digits, - and _, and starts with no digit.`;
  }
  if (field === 'version' && !SEMVER.test(value)) {
    return `Its version ${value} is no semantic version, as 1.2.3.`;
  }
  if (field === 'edition' && !(EDITIONS as readonly string[]).includes(value)) {
    return `Its edition is ${value}, where Rust has ${[...EDITIONS].reverse().join(', ')}.`;
  }
  if (field === 'rust-version' && !RUST_VERSION.test(value)) {
    return `Its rust-version ${value} is no version of Rust, as 1.85.`;
  }
  return undefined;
}

/** Reads a Cargo.toml: what it holds, and what is wrong with it, each on its line. */
export function readCargoToml(text: string): CargoToml {
  const document = readToml(text);
  if (document.faults.length) {
    return {
      read: false,
      dependencies: [],
      features: [],
      declared: [],
      findings: document.faults.map(fault => ({
        severity: 'error',
        message: `It cannot be read as TOML: ${fault.message}`,
        ...placeIn(text, fault.offset),
      })),
    };
  }
  const manifest = new Manifest(text, document.root);
  const parts = manifest.parts();
  return { read: true, ...parts, findings: [...manifest.findings].sort((a, b) => a.line - b.line) };
}

/** The name a crate goes by: its own, or else the folder its file is in. */
export const crateNameOf = (read: Pick<CargoToml, 'package'>, path: string): string =>
  (read.package?.fields.name ?? '') ||
  (path
    .replace(/[\\/]?Cargo\.toml$/i, '')
    .split(/[\\/]/)
    .pop() ??
    '') ||
  'crate';

/** A path as a Cargo.toml writes it: from the file's folder, with forward slashes, no ./ before it and no Cargo.toml
    after it. */
export const cratePathOf = (path: string): string =>
  path
    .trim()
    .replaceAll('\\', '/')
    .replace(/^(?:\.\/)+/, '')
    .replace(/(?:^|\/)Cargo\.toml$/i, '')
    .replace(/(?<!\/)\/+$/, '');

/* a glob of cargo's as an expression: * and ? stand for a part of a name, ** for folders */
const globOf = (pattern: string): RegExp =>
  new RegExp(
    `^${cratePathOf(pattern)
      .split('/')
      .map(part =>
        part === '**'
          ? '.+'
          : part
              .replace(/[.+^${}()|\\]/g, '\\$&')
              .replace(/\*/g, '[^/]*')
              .replace(/\?/g, '[^/]'),
      )
      .join('/')}$`,
  );
/** Whether a path of a workspace stands for several folders. */
export const isGlob = (path: string): boolean => /[*?[]/.test(path);
/** Whether a member of a workspace takes a folder: the folder itself, or one its glob stands for. */
export const memberTakes = (member: string, folder: string): boolean =>
  isGlob(member) ? globOf(member).test(cratePathOf(folder)) : cratePathOf(member) === cratePathOf(folder);
/** Whether a folder is a crate of a workspace: one a member takes that is not excluded. */
export const workspaceHolds = (workspace: Pick<CargoWorkspace, 'members' | 'exclude'>, folder: string): boolean =>
  workspace.members.some(one => memberTakes(one.path, folder)) &&
  !workspace.exclude.some(
    one => cratePathOf(folder) === cratePathOf(one) || cratePathOf(folder).startsWith(`${cratePathOf(one)}/`),
  );

/* a text that is given, as the agent and the designer give it */
const given = (value: string, what: string): string => {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`${what} is empty.`);
  }
  return trimmed;
};

/** Which fields are set: the package's own, or those a workspace gives its crates. */
export type CargoOwner = 'package' | 'workspace';
const fieldsAt = (owner: CargoOwner): string[] => (owner === 'package' ? ['package'] : ['workspace', 'package']);
/* sets what a path leads to, or takes it away where it is there */
const cleared = (text: string, path: readonly string[]): string =>
  nodeOf(readToml(text).root, path) ? withoutPath(text, path) : text;

/** Sets a field of the package, or of what the workspace gives its crates; an empty value takes it away. */
export function setField(text: string, owner: CargoOwner, field: CargoField, value: string): string {
  const path = [...fieldsAt(owner), field];
  const trimmed = value.trim();
  if (owner === 'workspace' && field === 'name') {
    throw new Error('A workspace gives its crates no name: each has its own.');
  }
  if (!trimmed) {
    if (field === 'name') {
      throw new Error('A package has a name.');
    }
    return cleared(text, path);
  }
  const refused = refusedField(field, trimmed);
  if (refused) {
    throw new Error(refused);
  }
  return withValue(text, path, tomlText(trimmed));
}
/** Takes a field of the package from its workspace (version.workspace = true). */
export function inheritField(text: string, field: CargoField): string {
  if (field === 'name') {
    throw new Error('A package has a name of its own.');
  }
  /* where its value was, so that the field keeps its line */
  const path = ['package', field];
  const node = nodeOf(readToml(text).root, path);
  const entry = node?.value ? node.entries.find(one => one.own && one.key.length === 1) : undefined;
  if (entry) {
    return `${text.slice(0, entry.span.start)}${field}.workspace = true${text.slice(entry.span.end)}`;
  }
  return withValue(cleared(text, path), ['package', `${field}`], '{ workspace = true }');
}
/** Sets the dependency resolver of the workspace. */
export function setResolver(text: string, resolver: string): string {
  if (!(RESOLVERS as readonly string[]).includes(resolver)) {
    throw new Error(`The resolver is one of ${RESOLVERS.join(', ')}.`);
  }
  return withValue(text, ['workspace', 'resolver'], tomlText(resolver));
}

/** Adds a folder to the members of the workspace. */
export function addMember(text: string, path: string): string {
  const folder = given(cratePathOf(path), 'The folder of the crate');
  if (stringsOf(nodeOf(readToml(text).root, ['workspace', 'members']))?.some(one => cratePathOf(one) === folder)) {
    throw new Error(`${folder} is a member already.`);
  }
  return withListed(text, ['workspace', 'members'], folder);
}
/** Takes a folder out of the members of the workspace; its files stay. */
export function removeMember(text: string, path: string): string {
  const folder = cratePathOf(path);
  const written = stringsOf(nodeOf(readToml(text).root, ['workspace', 'members']))?.find(
    one => cratePathOf(one) === folder,
  );
  if (written === undefined) {
    throw new Error(`${folder} is no member of it.`);
  }
  return withoutText(text, ['workspace', 'members'], written);
}

/** Where a dependency is written: among the package's of a use, or among those of the workspace. */
export type CargoPlace = CargoUse | 'workspace';
const placeOf = (place: CargoPlace): string[] =>
  place === 'workspace' ? ['workspace', 'dependencies'] : [TABLES[place]];
/** What is set of a dependency; what is left out stays as it is. A source replaces the one it had. */
export interface DependencyChange {
  readonly version?: string;
  readonly path?: string;
  readonly git?: string;
  readonly inherited?: boolean;
  readonly features?: readonly string[];
  readonly optional?: boolean;
}
/* the keys of a dependency a change sets, as TOML writes their values, and those it takes away */
function keysOf(change: DependencyChange): { set: Array<[string, string]>; gone: string[] } {
  const set: Array<[string, string]> = [];
  const gone: string[] = [];
  if (change.inherited) {
    set.push(['workspace', 'true']);
    /* the workspace says where it comes from */
    gone.push('version', 'path', 'git', 'branch', 'tag', 'rev', 'registry', 'default-features');
  } else if (change.version !== undefined || change.path !== undefined || change.git !== undefined) {
    gone.push('workspace');
  }
  for (const key of ['version', 'path', 'git'] as const) {
    const value = change[key]?.trim();
    if (value === undefined || change.inherited) {
      continue;
    }
    if (!value) {
      gone.push(key);
      continue;
    }
    if (key === 'version' && !REQUIREMENT.test(value)) {
      throw new Error(`${value} are no versions cargo reads, as 1.2 or >=1.2, <3.`);
    }
    set.push([key, tomlText(key === 'path' ? cratePathOf(value) || '.' : value)]);
  }
  if (change.features) {
    const features = change.features.map(one => one.trim()).filter(Boolean);
    if (features.length) {
      set.push(['features', tomlTexts(features)]);
    } else {
      gone.push('features');
    }
  }
  if (change.optional !== undefined) {
    if (change.optional) {
      set.push(['optional', 'true']);
    } else {
      gone.push('optional');
    }
  }
  return { set, gone };
}
/* a new dependency as cargo add writes it: the versions alone, or an inline table */
const freshOf = (set: ReadonlyArray<readonly [string, string]>): string =>
  set.length === 1 && set[0]?.[0] === 'version'
    ? set[0][1]
    : `{ ${set.map(([key, value]) => `${key} = ${value}`).join(', ')} }`;

/** Adds a dependency, or changes what is given of one there is, in the way it is written already. */
export function setDependency(text: string, place: CargoPlace, name: string, change: DependencyChange): string {
  const crate = given(name, 'The name of the crate');
  if (!CRATE_NAME.test(crate)) {
    throw new Error(`There is no crate called ${crate}: a name holds letters, digits, - and _.`);
  }
  if (place === 'workspace' && change.inherited) {
    throw new Error('A dependency of the workspace says itself where it comes from.');
  }
  if (change.optional && (place === 'workspace' || place === 'test')) {
    throw new Error('Only a dependency a package runs or is built with can be optional.');
  }
  const path = [...placeOf(place), crate];
  const { set, gone } = keysOf(change);
  const node = nodeOf(readToml(text).root, path);
  const sources = ['version', 'path', 'git', 'workspace'];
  const plain = stringOf(node);
  if (!node || plain !== undefined) {
    const all =
      plain !== undefined && !gone.includes('version') && !set.some(([key]) => key === 'version')
        ? [['version', tomlText(plain)] as const, ...set]
        : set;
    if (!all.some(([key]) => sources.includes(key))) {
      throw new Error(`${crate} needs its versions, a path, a git repository, or the workspace to come from.`);
    }
    return withValue(text, path, freshOf(all));
  }
  const left = [...node.children.keys()].filter(key => sources.includes(key) && !gone.includes(key));
  if (!left.length && !set.some(([key]) => sources.includes(key))) {
    throw new Error(`${crate} needs its versions, a path, a git repository, or the workspace to come from.`);
  }
  let changed = text;
  for (const [key, value] of set) {
    changed = withValue(changed, [...path, key], value);
  }
  for (const key of gone) {
    changed = cleared(changed, [...path, key]);
  }
  return changed;
}
/** Moves a dependency of the package to another use, as it is written. */
export function moveDependency(text: string, name: string, from: CargoUse, to: CargoUse): string {
  const read = readToml(text);
  const node = nodeOf(read.root, [TABLES[from], name]);
  if (!node) {
    throw new Error(`The package does not depend on ${name} to ${from}.`);
  }
  if (from === to) {
    return text;
  }
  if (nodeOf(read.root, [TABLES[to], name])) {
    throw new Error(`The package depends on ${name} to ${to} already.`);
  }
  const written = node.value
    ? text.slice(node.value.span.start, node.value.span.end)
    : freshOf(
        [...node.children].flatMap(([key, one]) =>
          one.value ? [[key, text.slice(one.value.span.start, one.value.span.end)] as const] : [],
        ),
      );
  return withValue(withoutPath(text, [TABLES[from], name]), [TABLES[to], name], written);
}
/** Takes a dependency away. */
export function removeDependency(text: string, place: CargoPlace, name: string): string {
  const path = [...placeOf(place), name];
  if (!nodeOf(readToml(text).root, path)) {
    throw new Error(`There is no dependency ${name} in its ${path.slice(0, -1).join('.')}.`);
  }
  return withoutPath(text, path);
}

/** Adds a feature, or sets what one turns on. */
export function setFeature(text: string, name: string, enables: readonly string[]): string {
  const feature = given(name, 'The name of the feature');
  if (!/^[\p{XID_Start}_0-9][\p{XID_Continue}\-+.]*$/u.test(feature)) {
    throw new Error(`There is no feature called ${feature}: a name holds letters, digits, -, _, + and dots.`);
  }
  return withValue(text, ['features', feature], tomlTexts(enables.map(one => one.trim()).filter(Boolean)));
}
/** Takes a feature away. */
export function removeFeature(text: string, name: string): string {
  if (!nodeOf(readToml(text).root, ['features', name])) {
    throw new Error(`The package has no feature ${name}.`);
  }
  return withoutPath(text, ['features', name]);
}
