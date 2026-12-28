/* Reads a package.json, with the place of each thing it says. */
import {
  JsonFault,
  type PackageDependency,
  type PackageFinding,
  type PackageJson,
  type PackageScript,
  type PackageWorkspace,
  type Placed,
} from './package-shapes';
import { nonEmpty, nth, present } from '../../../../core/platform/present';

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
    while (this.at < this.text.length && /[\s\uFEFF]/.test(nth(this.text, this.at))) {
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
export const NPM_NAME = /^(?:@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*$/;
/* a version as semantic versioning writes it (https://semver.org) */
export const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
export const DEPENDENCIES = ['dependencies', 'devDependencies'] as const;

export const isObject = (value: unknown): value is Record<string, unknown> =>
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
  nonEmpty(read.name) ??
  nonEmpty(
    path
      .replace(/[\\/]?package\.json$/i, '')
      .split(/[\\/]/)
      .pop(),
  ) ??
  'package';
