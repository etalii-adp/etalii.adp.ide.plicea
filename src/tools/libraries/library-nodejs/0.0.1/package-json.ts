/* A package.json as npm reads it (https://docs.npmjs.com/cli/configuring-npm/package-json), read with where each part
   is written, so that what is wrong is said on its line: the package's name, version and description, the workspaces of
   a solution (npm's workspaces, the folders of its packages), its scripts and its dependencies. It is changed as npm
   itself changes it (npm pkg set, npm install): the file is written again with its keys in the order they were, its
   indentation and its line endings, so that nothing but the change shows in a diff. */
import { DEPENDENCIES, NPM_NAME, SEMVER, isObject, readPackageJson } from './read-package-json';
import { drop } from '../../../../core/platform/drop';

/** Whether a workspace's path takes a folder: the folder itself, or one in the folder a * stands for. */
export function workspaceTakes(workspace: string, folder: string): boolean {
  const pattern = workspace.replace(/^\.\//, '').replace(/(?<!\/)\/+$/, '');
  const path = folder.replace(/^\.\//, '').replace(/(?<!\/)\/+$/, '');
  if (!pattern.includes('*')) {
    return pattern === path;
  }
  const expression = pattern
    .split('/')
    .map(part => (part === '**' ? '.+' : part.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]+')))
    .join('/');
  return new RegExp(`^${expression}$`).test(path);
}

/* the indentation of a JSON text: that of its first indented line, two spaces where none is */
const indentOf = (text: string): string => /\n([ \t]+)\S/.exec(text)?.[1] ?? '  ';

/** Writes a package.json again with a change made to its object, as npm writes it: the keys in the order they were,
    its indentation, its line endings and its last line ending. A file that is no object of JSON is refused. */
export function withPackage(text: string, change: (data: Record<string, unknown>) => void): string {
  const read = readPackageJson(text);
  if (!read.read) {
    throw new Error(`The package.json cannot be changed until it is read: ${read.findings[0]?.message ?? ''}`);
  }
  const data = JSON.parse(text.replace(/^\uFEFF/, '')) as Record<string, unknown>;
  change(data);
  const end = text.includes('\r\n') ? '\r\n' : '\n';
  const written = JSON.stringify(data, null, indentOf(text)).replace(/\n/g, end);
  return written + (text.slice(text.trimEnd().length).includes('\n') || !text ? end : '');
}

/* an object of the file by its key, made where it is not there yet */
const groupOf = (data: Record<string, unknown>, key: string): Record<string, unknown> => {
  const was = data[key];
  if (isObject(was)) {
    return was;
  }
  const made: Record<string, unknown> = {};
  data[key] = made;
  return made;
};
/* an object without a key, taken away where it holds no other */
const without = (data: Record<string, unknown>, key: string, name: string): void => {
  const group = data[key];
  if (!isObject(group) || !(name in group)) {
    throw new Error(`There is no ${name} in its ${key}.`);
  }
  drop(group, name);
  if (!Object.keys(group).length) {
    drop(data, key);
  }
};
/* a text that is given, as the agent and the designer give it */
const given = (value: string, what: string): string => {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`${what} is empty.`);
  }
  return trimmed;
};

/** The fields of a package a designer and the agent set. */
export const FIELDS = ['name', 'version', 'description'] as const;
export type PackageField = (typeof FIELDS)[number];

/** Sets the name, version or description of the package; an empty description takes it away. */
export const setField = (text: string, field: PackageField, value: string): string =>
  withPackage(text, data => {
    const trimmed = value.trim();
    if (field === 'description' && !trimmed) {
      delete data.description;
      return;
    }
    if (field === 'name' && (trimmed.length > 214 || !NPM_NAME.test(trimmed))) {
      throw new Error(`npm takes no package called ${trimmed}: a name is in lower case, without spaces.`);
    }
    if (field === 'version' && !SEMVER.test(trimmed)) {
      throw new Error(`${trimmed} is no semantic version, as 1.2.3.`);
    }
    data[field] = trimmed;
  });

/** Adds a script, or changes the command of one there is. */
export const setScript = (text: string, name: string, command: string): string =>
  withPackage(text, data => {
    groupOf(data, 'scripts')[given(name, 'The name of the script')] = given(command, 'The command');
  });

/** Takes a script away. */
export const removeScript = (text: string, name: string): string =>
  withPackage(text, data => {
    without(data, 'scripts', name);
  });

/** Adds a dependency, or changes the versions that fit of one there is, moving it to the dependencies of its use. */
export const setDependency = (text: string, name: string, range: string, dev: boolean): string =>
  withPackage(text, data => {
    const named = given(name, 'The name of the package');
    const other = dev ? 'dependencies' : 'devDependencies';
    if (isObject(data[other]) && named in data[other]) {
      without(data, other, named);
    }
    groupOf(data, dev ? 'devDependencies' : 'dependencies')[named] = given(range, 'The versions');
  });

/** Takes a dependency away, from the dependencies or the devDependencies it is in. */
export const removeDependency = (text: string, name: string): string =>
  withPackage(text, data => {
    const key = DEPENDENCIES.find(group => isObject(data[group]) && name in data[group]);
    if (!key) {
      throw new Error(`The package does not depend on ${name}.`);
    }
    without(data, key, name);
  });

/* the list the workspaces are written in, made where there is none */
const workspaceList = (data: Record<string, unknown>): unknown[] => {
  const was = data.workspaces;
  if (Array.isArray(was)) {
    return was;
  }
  if (isObject(was) && Array.isArray(was.packages)) {
    return was.packages;
  }
  const made: unknown[] = [];
  data.workspaces = made;
  return made;
};
/** A workspace's path as written: from the file's folder, with forward slashes and no ./ before it. */
export const workspacePathOf = (path: string): string =>
  path
    .trim()
    .replaceAll('\\', '/')
    .replace(/^\.\//, '')
    .replace(/\/package\.json$/i, '')
    .replace(/(?<!\/)\/+$/, '');

/** Adds a folder to the workspaces; a solution is private, as npm asks of a root of workspaces that is published. */
export const addWorkspace = (text: string, path: string): string =>
  withPackage(text, data => {
    const folder = given(workspacePathOf(path), 'The folder of the workspace');
    const list = workspaceList(data);
    if (list.includes(folder)) {
      throw new Error(`${folder} is a workspace already.`);
    }
    list.push(folder);
  });

/** Takes a folder out of the workspaces; its files stay. */
export const removeWorkspace = (text: string, path: string): string =>
  withPackage(text, data => {
    const folder = workspacePathOf(path);
    const list = workspaceList(data);
    const at = list.indexOf(folder);
    if (at < 0) {
      throw new Error(`${folder} is no workspace of it.`);
    }
    list.splice(at, 1);
  });
