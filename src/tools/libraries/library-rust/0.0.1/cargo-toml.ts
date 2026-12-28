/* A Cargo.toml as cargo reads it (https://doc.rust-lang.org/cargo/reference/manifest.html), read with where each part is
   written, so that what is wrong is said on its line: the package, the workspace with the folders of its crates and what
   they inherit of it, the dependencies of every use, the features and the targets it declares. It is changed as
   cargo add and a person change it, by splices of library-toml, so that nothing but the change shows in a diff. */
import {
  CRATE_NAME,
  type CargoToml,
  type CargoWorkspace,
  REQUIREMENT,
  cratePathOf,
  refusedField,
} from './read-cargo-toml';
import {
  nodeOf,
  readToml,
  stringOf,
  stringsOf,
  tomlText,
  tomlTexts,
  withListed,
  withValue,
  withoutPath,
  withoutText,
} from '../../library-toml/0.0.1/public';
import { type CargoField, type CargoUse, RESOLVERS, TABLES } from './cargo-fields';

/** The name a crate goes by: its own, or else the folder its file is in. */
export const crateNameOf = (read: Pick<CargoToml, 'package'>, path: string): string =>
  (read.package?.fields.name ?? '') ||
  (path
    .replace(/[\\/]?Cargo\.toml$/i, '')
    .split(/[\\/]/)
    .pop() ??
    '') ||
  'crate';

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
  readonly version?: string | undefined;
  readonly path?: string | undefined;
  readonly git?: string | undefined;
  readonly inherited?: boolean | undefined;
  readonly features?: readonly string[] | undefined;
  readonly optional?: boolean | undefined;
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
