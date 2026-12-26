/* A package.json as npm reads it (https://docs.npmjs.com/cli/configuring-npm/package-json), read with where each part
   is written, so that what is wrong is said on its line: the package's name, version and description, the workspaces of
   a solution (npm's workspaces, the folders of its packages), its scripts and its dependencies. It is changed as npm
   itself changes it (npm pkg set, npm install): the file is written again with its keys in the order they were, its
   indentation and its line endings, so that nothing but the change shows in a diff. */
import { present } from '../../../../core/platform/present';
import { drop } from '../../../../core/platform/drop';

/** The document of a package.json as the Node.js tools read it: the text of the file. */
export interface PackageBox {
  text: string;
}

/** Something wrong with the file, on the line and column it is written on, from 1. */
export interface PackageFinding {
  readonly severity: 'error' | 'warning';
  readonly message: string;
  readonly line: number;
  readonly column: number;
}
/** A script of the package, as npm run starts it. */
export interface PackageScript {
  readonly name: string;
  readonly command: string;
  readonly line: number;
}
/** What the package depends on: a package of npm by its name, with the versions that fit. */
export interface PackageDependency {
  readonly name: string;
  readonly range: string;
  /* true where only its development needs it (devDependencies) */
  readonly dev: boolean;
  readonly line: number;
}
/** A folder of the workspaces, as written: a path from the file's folder, which may end in a * for every folder in it. */
export interface PackageWorkspace {
  readonly path: string;
  readonly line: number;
}
/** What a package.json holds. */
export interface PackageJson {
  /* whether it was read as an object of JSON; nothing else holds where it was not */
  readonly read: boolean;
  readonly name: string;
  readonly version: string;
  readonly description: string;
  readonly private: boolean;
  /* module or commonjs, as its type says; commonjs where it says nothing */
  readonly type: string;
  readonly workspaces: readonly PackageWorkspace[];
  readonly scripts: readonly PackageScript[];
  readonly dependencies: readonly PackageDependency[];
  readonly findings: readonly PackageFinding[];
}

/* A value of JSON with where it is written, as the reader below makes it. */
interface Placed {
  readonly value: unknown;
  readonly line: number;
  readonly column: number;
  /* the keys of an object, each with where its key is written and its value */
  readonly keys?: ReadonlyMap<string, { readonly line: number; readonly column: number; readonly value: Placed }>;
  readonly items?: readonly Placed[];
}
class JsonFault extends Error {
  readonly offset: number;
  constructor(message: string, offset: number) {
    super(message);
    this.offset = offset;
  }
}

/* the line and column of an offset, from 1 */
function placeOf(text: string, offset: number): { line: number; column: number } {
  const before = text.slice(0, offset);
  const line = before.split('\n').length;
  return { line, column: offset - before.lastIndexOf('\n') };
}

/* A reader of JSON that keeps where each value is written. JSON.parse says no more than where it stopped. */
class Reader {
  private at = 0;
  private readonly text: string;
  constructor(text: string) {
    this.text = text;
  }

  read(): Placed {
    this.space();
    const value = this.value();
    this.space();
    if (this.at < this.text.length) {
      throw new JsonFault('Something follows the end of the JSON.', this.at);
    }
    return value;
  }

  private space(): void {
    while (this.at < this.text.length && /[\s\uFEFF]/.test(this.text[this.at])) {
      this.at++;
    }
  }

  private placed(value: unknown, offset: number, more: Partial<Placed> = {}): Placed {
    return { value, ...placeOf(this.text, offset), ...more };
  }

  private value(): Placed {
    const start = this.at;
    const next = this.text[this.at];
    if (next === '{') {
      return this.object();
    }
    if (next === '[') {
      return this.array();
    }
    if (next === '"') {
      return this.placed(this.string(), start);
    }
    const word = /^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)/.exec(this.text.slice(this.at));
    if (!word) {
      throw new JsonFault(
        next === undefined ? 'The JSON ends where a value is expected.' : `${next} is no value of JSON.`,
        this.at,
      );
    }
    this.at += word[0].length;
    return this.placed(JSON.parse(word[0]), start);
  }

  private string(): string {
    const start = this.at;
    this.at++;
    while (this.at < this.text.length && this.text[this.at] !== '"') {
      if (this.text[this.at] === '\n') {
        throw new JsonFault('A text of JSON goes on past the end of its line.', start);
      }
      this.at += this.text[this.at] === '\\' ? 2 : 1;
    }
    if (this.at >= this.text.length) {
      throw new JsonFault('A text of JSON is not closed.', start);
    }
    this.at++;
    try {
      return JSON.parse(this.text.slice(start, this.at)) as string;
    } catch {
      throw new JsonFault('A text of JSON holds an escape that is not one.', start);
    }
  }

  private expect(char: string, what: string): void {
    this.space();
    if (this.text[this.at] !== char) {
      throw new JsonFault(`${what} is expected here.`, this.at);
    }
    this.at++;
  }

  private object(): Placed {
    const start = this.at;
    this.at++;
    const keys = new Map<string, { line: number; column: number; value: Placed }>();
    const value: Record<string, unknown> = {};
    this.space();
    if (this.text[this.at] === '}') {
      this.at++;
      return this.placed(value, start, { keys });
    }
    for (;;) {
      this.space();
      if (this.text[this.at] !== '"') {
        throw new JsonFault('A key in double quotes is expected here.', this.at);
      }
      const keyAt = this.at;
      const key = this.string();
      this.expect(':', 'A colon');
      this.space();
      const one = this.value();
      if (!keys.has(key)) {
        keys.set(key, { ...placeOf(this.text, keyAt), value: one });
      }
      value[key] = one.value;
      this.space();
      if (this.text[this.at] === ',') {
        this.at++;
        continue;
      }
      this.expect('}', 'A comma or a closing brace');
      return this.placed(value, start, { keys });
    }
  }

  private array(): Placed {
    const start = this.at;
    this.at++;
    const items: Placed[] = [];
    this.space();
    if (this.text[this.at] === ']') {
      this.at++;
      return this.placed([], start, { items });
    }
    for (;;) {
      this.space();
      items.push(this.value());
      this.space();
      if (this.text[this.at] === ',') {
        this.at++;
        continue;
      }
      this.expect(']', 'A comma or a closing bracket');
      return this.placed(
        items.map(one => one.value),
        start,
        { items },
      );
    }
  }
}

/* the rules npm holds a package's name to (https://docs.npmjs.com/cli/configuring-npm/package-json#name) */
const NPM_NAME = /^(?:@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*$/;
/* a version as semantic versioning writes it (https://semver.org) */
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const DEPENDENCIES = ['dependencies', 'devDependencies'] as const;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/* the folders of the workspaces, as an array of them or the packages of an object, as Yarn wrote them too */
function workspacesOf(placed: Placed | undefined): Placed | undefined {
  if (placed && isObject(placed.value)) {
    return placed.keys?.get('packages')?.value;
  }
  return placed;
}

/* the findings and parts of a package.json whose JSON was read */
function partsOf(root: Placed): Omit<PackageJson, 'read'> {
  const findings: PackageFinding[] = [];
  const said = (severity: PackageFinding['severity'], message: string, where: { line: number; column: number }) =>
    findings.push({ severity, message, line: where.line, column: where.column });
  const keyed = present(root.keys, 'root.keys');
  const textOf = (key: string): string => {
    const one = keyed.get(key);
    if (!one) {
      return '';
    }
    if (typeof one.value.value !== 'string') {
      said('error', `Its ${key} is no text.`, one);
      return '';
    }
    return one.value.value;
  };
  const name = textOf('name');
  const version = textOf('version');
  const description = textOf('description');
  const type = textOf('type') || 'commonjs';
  const named = keyed.get('name');
  if (named && name && (name.length > 214 || !NPM_NAME.test(name))) {
    said(
      'warning',
      `npm takes no package called ${name}: a name is in lower case, without spaces, and at most 214 characters long.`,
      named,
    );
  }
  const versioned = keyed.get('version');
  if (versioned && version && !SEMVER.test(version)) {
    said('warning', `Its version ${version} is no semantic version, as 1.2.3.`, versioned);
  }
  const typed = keyed.get('type');
  if (typed && !['module', 'commonjs'].includes(type)) {
    said('error', `Its type is ${type}, where Node.js reads module or commonjs.`, typed);
  }
  const privately = keyed.get('private');
  if (privately && typeof privately.value.value !== 'boolean') {
    said('error', 'Its private is neither true nor false.', privately);
  }
  const workspaces: PackageWorkspace[] = [];
  const spaces = keyed.get('workspaces');
  if (spaces) {
    const list = workspacesOf(spaces.value);
    if (!list?.items) {
      said('error', 'Its workspaces are no list of folders.', spaces);
    } else {
      const seen = new Set<string>();
      for (const one of list.items) {
        if (typeof one.value !== 'string' || !one.value.trim()) {
          said('error', 'A workspace is no path of a folder.', one);
          continue;
        }
        if (seen.has(one.value)) {
          said('warning', `The workspace ${one.value} is named twice.`, one);
          continue;
        }
        seen.add(one.value);
        workspaces.push({ path: one.value, line: one.line });
      }
    }
  }
  const scripts: PackageScript[] = [];
  const scripted = keyed.get('scripts');
  if (scripted) {
    if (!isObject(scripted.value.value)) {
      said('error', 'Its scripts are no object of names and commands.', scripted);
    } else {
      for (const [key, one] of scripted.value.keys ?? []) {
        if (typeof one.value.value !== 'string') {
          said('error', `The script ${key} is no command.`, one);
          continue;
        }
        scripts.push({ name: key, command: one.value.value, line: one.line });
      }
    }
  }
  const dependencies: PackageDependency[] = [];
  for (const group of DEPENDENCIES) {
    const listed = keyed.get(group);
    if (!listed) {
      continue;
    }
    if (!isObject(listed.value.value)) {
      said('error', `Its ${group} are no object of packages and versions.`, listed);
      continue;
    }
    for (const [key, one] of listed.value.keys ?? []) {
      if (typeof one.value.value !== 'string') {
        said('error', `The version of ${key} in ${group} is no text.`, one);
        continue;
      }
      if (group === 'devDependencies' && dependencies.some(dependency => dependency.name === key)) {
        said('warning', `${key} is in both dependencies and devDependencies.`, one);
      }
      dependencies.push({ name: key, range: one.value.value, dev: group === 'devDependencies', line: one.line });
    }
  }
  return {
    name,
    version,
    description,
    private: privately?.value.value === true,
    type,
    workspaces,
    scripts,
    dependencies,
    findings,
  };
}

const NOTHING: Omit<PackageJson, 'read' | 'findings'> = {
  name: '',
  version: '',
  description: '',
  private: false,
  type: 'commonjs',
  workspaces: [],
  scripts: [],
  dependencies: [],
};

/** Reads a package.json: what it holds, and what is wrong with it, each on its line. */
export function readPackageJson(text: string): PackageJson {
  let root: Placed;
  try {
    root = new Reader(text).read();
  } catch (error) {
    const fault = error instanceof JsonFault ? error : new JsonFault(String(error), 0);
    return {
      read: false,
      ...NOTHING,
      findings: [{ severity: 'error', message: `It is no JSON: ${fault.message}`, ...placeOf(text, fault.offset) }],
    };
  }
  if (!isObject(root.value)) {
    return {
      read: false,
      ...NOTHING,
      findings: [{ severity: 'error', message: 'It is no object of JSON, as a package.json is.', line: 1, column: 1 }],
    };
  }
  return { read: true, ...partsOf(root) };
}

/** The name a package goes by: its own, or else the folder its file is in. */
export const packageNameOf = (read: Pick<PackageJson, 'name'>, path: string): string =>
  read.name ||
  path
    .replace(/[\\/]?package\.json$/i, '')
    .split(/[\\/]/)
    .pop() ||
  'package';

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
