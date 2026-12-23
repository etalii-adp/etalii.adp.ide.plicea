/* A pyproject.toml as the tools of Python read it (https://packaging.python.org/en/latest/specifications/pyproject-toml),
   read with where each part is written, so that what is wrong is said on its line: the project with its fields, its
   dependencies to run, its extras and its groups (PEP 735), the programs it installs, and, as uv reads them
   (https://docs.astral.sh/uv/concepts/projects/workspaces), the workspace with the folders of its projects and where a
   dependency comes from when an index does not have it. It is changed as `uv add` and a person change it, by splices of
   library-toml, so that nothing but the change shows in a diff. */
import {
  booleanOf,
  nodeOf,
  placeIn,
  readToml,
  stringOf,
  stringsOf,
  tomlText,
  withListed,
  withoutPath,
  withoutText,
  withTextFor,
  withValue,
  type TomlNode,
  type TomlValue,
} from '../../library-toml/0.0.1/public';
import { areVersions, isPythonName, readRequirement, requirementText, sameName, type Requirement } from './requirement';

/** The document of a pyproject.toml as the Python tools read it: the text of the file. */
export interface PyprojectBox {
  text: string;
}
/** Something wrong with the file, on the line and column it is written on, from 1. */
export interface PyprojectFinding {
  readonly severity: 'error' | 'warning';
  readonly message: string;
  readonly line: number;
  readonly column: number;
}

/** The fields of a project a designer and the agent set, as the file calls them. */
export const FIELDS = ['name', 'version', 'description', 'requires-python', 'readme', 'license'] as const;
export type PythonField = (typeof FIELDS)[number];
/** What the project says of its fields: the value of each it has as a text. */
export type PythonFields = Readonly<Partial<Record<PythonField, string>>>;

/** What a dependency is needed for: run, an extra a person asks for (extra:plot), or a group of those who work on it
    (group:dev). */
export type PythonUse = 'run' | `extra:${string}` | `group:${string}`;
/** Where a dependency comes from when an index does not have it (tool.uv.sources). */
export const SOURCES = ['index', 'workspace', 'path', 'git', 'address'] as const;
export type PythonSource = (typeof SOURCES)[number];

/** A package the project depends on. */
export interface PythonDependency extends Requirement {
  readonly use: PythonUse;
  readonly source: PythonSource;
  /* the folder, the repository or the address it comes from, where the source is one of those */
  readonly from: string;
  /* the text it is written as */
  readonly text: string;
  readonly line: number;
}
/** A program the project installs: the name it is started by, and the function it calls, as atlas.cli:main. */
export interface PythonScript {
  readonly name: string;
  readonly target: string;
  /* whether it opens windows of its own (gui-scripts), so that Windows shows no console beside it */
  readonly windowed: boolean;
  readonly line: number;
}
/** A folder of the workspace's projects, as written: a path, which may hold a * for every folder there. */
export interface PythonMember {
  readonly path: string;
  readonly line: number;
}
export interface PythonWorkspace {
  readonly members: readonly PythonMember[];
  readonly exclude: readonly string[];
}
/** What a pyproject.toml holds. */
export interface Pyproject {
  /* whether it was read as TOML; nothing else holds where it was not */
  readonly read: boolean;
  /* the fields of its [project]; none where it has no such table */
  readonly fields?: PythonFields;
  /* whether it says how it is built ([build-system]), so that it is installed as a package */
  readonly packaged: boolean;
  readonly workspace?: PythonWorkspace;
  readonly dependencies: readonly PythonDependency[];
  /* the extras and the groups it has, those without a dependency among them */
  readonly uses: readonly PythonUse[];
  readonly scripts: readonly PythonScript[];
  /* whether it sets up the type checker mypy ([tool.mypy]) */
  readonly typed: boolean;
  /* the line its readme is named on, where it is a file */
  readonly readmeLine: number;
  readonly findings: readonly PyprojectFinding[];
}

const PROJECT = 'project';
const GROUPS = 'dependency-groups';
const EXTRAS = 'optional-dependencies';
const WORKSPACE = ['tool', 'uv', 'workspace'];
const UV_SOURCES = ['tool', 'uv', 'sources'];
const SCRIPTS = 'scripts';
const WINDOWED = 'gui-scripts';
/* a version (PEP 440), as 1.2.0, 2026.1rc1 or 1.0.dev3+local */
const VERSION =
  /^v?(?:\d+!)?\d+(?:\.\d+)*(?:[-_.]?(?:a|b|c|rc|alpha|beta|pre|preview)[-_.]?\d*)?(?:-\d+|[-_.]?(?:post|rev|r)[-_.]?\d*)?(?:[-_.]?dev[-_.]?\d*)?(?:\+[a-z0-9]+(?:[-_.][a-z0-9]+)*)?$/i;
/* a function with no space around its colon */
const parted = (target: string): string =>
  target
    .split(':')
    .map(part => part.trim())
    .join(':');
/** The function a script calls, as package.module:function, without the extras that once could be after it. */
export const calledBy = (target: string): string =>
  parted(target.endsWith(']') && target.includes('[') ? target.slice(0, target.indexOf('[')) : target);
const TARGET =
  /^[\p{XID_Start}_][\p{XID_Continue}]*(?:\.[\p{XID_Start}_][\p{XID_Continue}]*)*(?::[\p{XID_Start}_][\p{XID_Continue}.]*)?$/u;

/* where a use is written */
const pathOfUse = (use: PythonUse): string[] =>
  use === 'run'
    ? [PROJECT, 'dependencies']
    : use.startsWith('extra:')
      ? [PROJECT, EXTRAS, use.slice('extra:'.length)]
      : [GROUPS, use.slice('group:'.length)];
/** What a use is called where it is listed. */
export const useSaid = (use: PythonUse): string =>
  use === 'run'
    ? 'Running it'
    : use.startsWith('extra:')
      ? `The extra ${use.slice('extra:'.length)}`
      : `The group ${use.slice('group:'.length)}`;
/** A use as a text says it; nothing where it says none. */
export function useOf(text: string): PythonUse | undefined {
  const [kind, name = ''] = text.split(':', 2);
  if (text === 'run') {
    return 'run';
  }
  return (kind === 'extra' || kind === 'group') && isPythonName(name) ? `${kind}:${name}` : undefined;
}

/* reads the parts of a file, and keeps what is wrong with them */
class Reading {
  readonly findings: PyprojectFinding[] = [];
  private readonly text: string;
  private readonly root: TomlNode;
  constructor(text: string, root: TomlNode) {
    this.text = text;
    this.root = root;
  }

  parts(): Omit<Pyproject, 'read' | 'findings'> {
    const project = nodeOf(this.root, [PROJECT]);
    const shared = nodeOf(this.root, WORKSPACE);
    const workspace = shared ? this.workspace(shared) : undefined;
    const fields = project ? this.fields(project) : undefined;
    if (!project && !workspace) {
      this.say(
        'error',
        nodeOf(this.root, ['tool', 'poetry'])
          ? 'It describes the project for Poetry alone ([tool.poetry]): pip, uv and Poetry 2 read it from a [project].'
          : 'It has neither a [project] nor a [tool.uv.workspace], so it describes no project.',
      );
    }
    const dependencies: PythonDependency[] = [];
    const uses: PythonUse[] = [];
    if (project) {
      dependencies.push(...this.dependencies(project.children.get('dependencies'), 'run'));
      uses.push('run');
    }
    for (const [name, node] of project?.children.get(EXTRAS)?.children ?? []) {
      uses.push(`extra:${name}`);
      dependencies.push(...this.dependencies(node, `extra:${name}`));
    }
    const groups = this.root.children.get(GROUPS)?.children;
    for (const [name, node] of groups ?? []) {
      uses.push(`group:${name}`);
      dependencies.push(...this.dependencies(node, `group:${name}`));
      this.included(name, node, new Set([...(groups?.keys() ?? [])].map(sameName)));
    }
    this.sources(dependencies);
    const readme = project?.children.get('readme');
    return {
      ...(fields ? { fields } : {}),
      packaged:
        !!nodeOf(this.root, ['build-system']) && booleanOf(nodeOf(this.root, ['tool', 'uv', 'package'])) !== false,
      ...(workspace ? { workspace } : {}),
      dependencies,
      uses,
      scripts: project
        ? [...this.scripts(project.children.get(SCRIPTS), false), ...this.scripts(project.children.get(WINDOWED), true)]
        : [],
      typed: !!nodeOf(this.root, ['tool', 'mypy']),
      readmeLine: readme ? this.placeOf(readme).line : 1,
    };
  }

  private say(severity: PyprojectFinding['severity'], message: string, node?: TomlNode): void {
    this.findings.push({ severity, message, ...this.placeOf(node) });
  }
  private sayAt(severity: PyprojectFinding['severity'], message: string, value: TomlValue): void {
    this.findings.push({ severity, message, ...placeIn(this.text, value.span.start) });
  }
  private placeOf(node?: TomlNode): { readonly line: number; readonly column: number } {
    return placeIn(this.text, node?.offset ?? 0);
  }

  /* the fields of [project], each held to its form; one that is worked out when it is built (dynamic) has none */
  private fields(project: TomlNode): PythonFields {
    const worked = stringsOf(project.children.get('dynamic')) ?? [];
    const fields: Partial<Record<PythonField, string>> = {};
    for (const field of FIELDS) {
      const held = project.children.get(field);
      const value = stringOf(held);
      if (held && value === undefined) {
        /* a readme and a licence may be tables, as { file = "LICENSE" } */
        if ((field !== 'readme' && field !== 'license') || (held.value && held.value.kind !== 'inline')) {
          this.say('error', `Its ${field} is no text.`, held);
        }
        continue;
      }
      if (value === undefined) {
        continue;
      }
      fields[field] = value;
      const refused = refusedField(field, value);
      if (refused) {
        this.say('error', refused, held);
      }
      if (worked.includes(field)) {
        this.say('error', `Its ${field} is written here and named in dynamic too: it is one or the other.`, held);
      }
    }
    if (!project.children.has('name')) {
      this.say('error', 'The project has no name.', project);
    }
    if (!project.children.has('version') && !worked.includes('version')) {
      this.say('error', 'The project has no version: give it one, or name version in dynamic.', project);
    }
    return fields;
  }

  private dependencies(node: TomlNode | undefined, use: PythonUse): PythonDependency[] {
    if (!node) {
      return [];
    }
    if (!node.value?.items) {
      this.say('error', `The dependencies of ${pathOfUse(use).join('.')} are no list.`, node);
      return [];
    }
    const found: PythonDependency[] = [];
    for (const one of node.value.items) {
      /* a group may take in another: { include-group = "test" } */
      if (one.kind === 'inline' && use.startsWith('group:')) {
        continue;
      }
      const text = one.kind === 'string' ? String(one.value) : '';
      const requirement = readRequirement(text);
      if (!requirement) {
        this.sayAt('error', `${text || 'This'} is no dependency, as httpx>=0.28 or rich[jupyter]~=14.0.`, one);
        continue;
      }
      if (found.some(other => sameName(other.name) === sameName(requirement.name) && !other.marker)) {
        this.sayAt('warning', `${requirement.name} is there twice.`, one);
      }
      found.push({
        ...requirement,
        use,
        source: requirement.address ? 'address' : 'index',
        from: requirement.address,
        text,
        line: placeIn(this.text, one.span.start).line,
      });
    }
    return found;
  }
  /* the groups a group takes in, which are there */
  private included(name: string, node: TomlNode, groups: ReadonlySet<string>): void {
    for (const one of node.value?.items ?? []) {
      const taken =
        one.kind === 'inline'
          ? /include-group\s*=\s*["']([^"']+)["']/.exec(this.text.slice(one.span.start, one.span.end))?.[1]
          : undefined;
      if (one.kind === 'inline' && (!taken || !groups.has(sameName(taken)))) {
        this.sayAt(
          'error',
          taken
            ? `The group ${name} takes in ${taken}, which is no group of it.`
            : `An entry of the group ${name} is neither a dependency nor another group (include-group).`,
          one,
        );
      }
    }
  }
  /* where uv takes a dependency from, put on each dependency of that name */
  private sources(dependencies: PythonDependency[]): void {
    for (const [name, node] of nodeOf(this.root, UV_SOURCES)?.children ?? []) {
      const textAt = (key: string): string => stringOf(node.children.get(key)) ?? '';
      const source: PythonSource = booleanOf(node.children.get('workspace'))
        ? 'workspace'
        : textAt('path')
          ? 'path'
          : textAt('git')
            ? 'git'
            : textAt('url')
              ? 'address'
              : 'index';
      const from = textAt('path') || textAt('git') || textAt('url');
      let used = false;
      for (const [at, one] of dependencies.entries()) {
        if (sameName(one.name) === sameName(name)) {
          used = true;
          dependencies[at] = { ...one, source, from };
        }
      }
      /* those of a workspace hold for its projects, whose dependencies are not seen from here */
      if (!used && !nodeOf(this.root, WORKSPACE)) {
        this.say('warning', `It says where ${name} comes from, and does not depend on it.`, node);
      }
    }
  }

  private scripts(table: TomlNode | undefined, windowed: boolean): PythonScript[] {
    return [...(table?.children ?? [])].map(([name, node]) => {
      const target = stringOf(node) ?? '';
      if (!TARGET.test(calledBy(target))) {
        this.say('error', `The program ${name} calls no function, as atlas.cli:main.`, node);
      }
      return { name, target, windowed, line: this.placeOf(node).line };
    });
  }

  private workspace(node: TomlNode): PythonWorkspace {
    const members: PythonMember[] = [];
    const listed = node.children.get('members');
    if (listed && !listed.value?.items) {
      this.say('error', 'The members of the workspace are no list of folders.', listed);
    }
    for (const one of listed?.value?.items ?? []) {
      const path = one.kind === 'string' ? String(one.value) : '';
      if (!path.trim()) {
        this.sayAt('error', 'A member is no path of a folder.', one);
      } else if (members.some(other => other.path === path)) {
        this.sayAt('warning', `The member ${path} is named twice.`, one);
      } else {
        members.push({ path, line: placeIn(this.text, one.span.start).line });
      }
    }
    return { members, exclude: stringsOf(node.children.get('exclude')) ?? [] };
  }
}

/* why a field cannot have a value; nothing where it can */
function refusedField(field: PythonField, value: string): string | undefined {
  if (field === 'name' && !isPythonName(value)) {
    return `There is no project called ${value || 'nothing'}: a name holds letters, digits, -, _ and dots, and starts and ends with a letter or a digit.`;
  }
  if (field === 'version' && !VERSION.test(value)) {
    return `Its version ${value} is no version of Python packages, as 1.2.0.`;
  }
  if (field === 'requires-python' && !areVersions(value)) {
    return `Its requires-python ${value} names no versions of Python, as >=3.12.`;
  }
  return undefined;
}

/** Reads a pyproject.toml: what it holds, and what is wrong with it, each on its line. */
export function readPyproject(text: string): Pyproject {
  const document = readToml(text);
  if (document.faults.length) {
    return {
      read: false,
      packaged: false,
      dependencies: [],
      uses: [],
      scripts: [],
      typed: false,
      readmeLine: 1,
      findings: document.faults.map(fault => ({
        severity: 'error',
        message: `It cannot be read as TOML: ${fault.message}`,
        ...placeIn(text, fault.offset),
      })),
    };
  }
  const reading = new Reading(text, document.root);
  const parts = reading.parts();
  return { read: true, ...parts, findings: [...reading.findings].sort((a, b) => a.line - b.line) };
}

/** A path as a pyproject.toml writes it: from the file's folder, with forward slashes, no ./ before it and no
    pyproject.toml after it. */
export const projectPathOf = (path: string): string =>
  path
    .trim()
    .replaceAll('\\', '/')
    .replace(/^(?:\.\/)+/, '')
    .replace(/(?:^|\/)pyproject\.toml$/i, '')
    .replace(/(?<!\/)\/+$/, '');
/** The name a project goes by: its own, or else the folder its file is in. */
export const projectNameOf = (read: Pick<Pyproject, 'fields'>, path: string): string =>
  (read.fields?.name ?? '') || (projectPathOf(path).split('/').pop() ?? '') || 'project';

/* a glob of uv's as an expression: * and ? stand for a part of a name, ** for folders */
const globOf = (pattern: string): RegExp =>
  new RegExp(
    `^${projectPathOf(pattern)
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
  isGlob(member) ? globOf(member).test(projectPathOf(folder)) : projectPathOf(member) === projectPathOf(folder);
/** Whether a folder is a project of a workspace: one a member takes that is not excluded. */
export const workspaceHolds = (workspace: PythonWorkspace, folder: string): boolean =>
  workspace.members.some(one => memberTakes(one.path, folder)) &&
  !workspace.exclude.some(one => memberTakes(one, folder));

/* a text that is given, as the agent and the designer give it */
const given = (value: string, what: string): string => {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`${what} is empty.`);
  }
  return trimmed;
};
const cleared = (text: string, path: readonly string[]): string =>
  nodeOf(readToml(text).root, path) ? withoutPath(text, path) : text;

/** Sets a field of the project; an empty value takes it away. */
export function setField(text: string, field: PythonField, value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    if (field === 'name' || field === 'version') {
      throw new Error(`A project has a ${field}.`);
    }
    return cleared(text, [PROJECT, field]);
  }
  const refused = refusedField(field, trimmed);
  if (refused) {
    throw new Error(refused);
  }
  return withValue(text, [PROJECT, field], tomlText(trimmed));
}

/** Adds a folder to the members of the workspace. */
export function addMember(text: string, path: string): string {
  const folder = given(projectPathOf(path), 'The folder of the project');
  const members = [...WORKSPACE, 'members'];
  if (stringsOf(nodeOf(readToml(text).root, members))?.some(one => projectPathOf(one) === folder)) {
    throw new Error(`${folder} is a member already.`);
  }
  return withListed(text, members, folder);
}
/** Takes a folder out of the members of the workspace; its files stay. */
export function removeMember(text: string, path: string): string {
  const folder = projectPathOf(path);
  const members = [...WORKSPACE, 'members'];
  const written = stringsOf(nodeOf(readToml(text).root, members))?.find(one => projectPathOf(one) === folder);
  if (written === undefined) {
    throw new Error(`${folder} is no member of it.`);
  }
  return withoutText(text, members, written);
}

/** What is set of a dependency; what is left out stays as it is. */
export interface DependencyChange {
  readonly versions?: string;
  readonly extras?: readonly string[];
  readonly marker?: string;
  readonly source?: PythonSource;
  /* the folder, the git repository or the address it comes from, where the source is one of those */
  readonly from?: string;
}
/* the dependency of a name a use has now */
const heldIn = (text: string, use: PythonUse, name: string): PythonDependency | undefined =>
  readPyproject(text).dependencies.find(one => one.use === use && sameName(one.name) === sameName(name));
/* the name tool.uv.sources has a dependency under, which may be written another way */
const sourceKey = (text: string, name: string): string | undefined =>
  [...(nodeOf(readToml(text).root, UV_SOURCES)?.children.keys() ?? [])].find(one => sameName(one) === sameName(name));
/* where uv takes a dependency from, written, or taken away where an index has it */
function withSource(text: string, name: string, source: PythonSource, from: string): string {
  const key = sourceKey(text, name) ?? name;
  if (source === 'index') {
    return cleared(text, [...UV_SOURCES, key]);
  }
  const value =
    source === 'workspace'
      ? '{ workspace = true }'
      : source === 'path'
        ? `{ path = ${tomlText(given(projectPathOf(from), 'The folder it is in') || '.')}, editable = true }`
        : source === 'git'
          ? `{ git = ${tomlText(given(from, 'The address of its git repository'))} }`
          : `{ url = ${tomlText(given(from, 'The address it comes from'))} }`;
  return withValue(text, [...UV_SOURCES, key], value);
}

/** Adds a dependency, or changes what is given of one there is. */
export function setDependency(text: string, use: PythonUse, name: string, change: DependencyChange): string {
  const project = given(name, 'The name of the package');
  if (!isPythonName(project)) {
    throw new Error(`There is no package called ${project}: a name holds letters, digits, -, _ and dots.`);
  }
  const was = heldIn(text, use, project);
  const versions = (change.versions ?? was?.versions ?? '').trim();
  if (versions && !areVersions(versions)) {
    throw new Error(`${versions} are no versions, as >=2.31 or >=1.2,<3.`);
  }
  const extras = (change.extras ?? was?.extras ?? []).map(one => one.trim()).filter(Boolean);
  const odd = extras.find(one => !isPythonName(one));
  if (odd !== undefined) {
    throw new Error(`There is no extra called ${odd}: a name holds letters, digits, -, _ and dots.`);
  }
  const text508 = requirementText({
    name: was?.name ?? project,
    extras,
    versions,
    /* an address written in the dependency itself stays until its source is another */
    address: change.source === undefined && !versions ? (was?.address ?? '') : '',
    marker: (change.marker ?? was?.marker ?? '').trim(),
  });
  if (!readRequirement(text508)) {
    throw new Error(`${text508} is no dependency.`);
  }
  const path = pathOfUse(use);
  const written = was ? withTextFor(text, path, was.text, text508) : withListed(text, path, text508);
  return change.source === undefined ? written : withSource(written, project, change.source, change.from ?? '');
}
/** Takes a dependency away, and where uv takes it from with it, once nothing else of the project needs it. */
export function removeDependency(text: string, use: PythonUse, name: string): string {
  const was = heldIn(text, use, name);
  if (!was) {
    throw new Error(`There is no dependency ${name} in ${pathOfUse(use).join('.')}.`);
  }
  const left = withoutText(text, pathOfUse(use), was.text);
  const key = sourceKey(left, name);
  const read = readPyproject(left);
  return key === undefined || read.workspace || read.dependencies.some(one => sameName(one.name) === sameName(name))
    ? left
    : withoutPath(left, [...UV_SOURCES, key]);
}
/** Moves a dependency to another use, as it is written. */
export function moveDependency(text: string, name: string, from: PythonUse, to: PythonUse): string {
  const was = heldIn(text, from, name);
  if (!was) {
    throw new Error(`There is no dependency ${name} in ${pathOfUse(from).join('.')}.`);
  }
  if (from === to) {
    return text;
  }
  if (heldIn(text, to, name)) {
    throw new Error(`${name} is in ${pathOfUse(to).join('.')} already.`);
  }
  return withListed(withoutText(text, pathOfUse(from), was.text), pathOfUse(to), was.text);
}

/** Adds a program the project installs, or sets the function one calls. */
export function setScript(text: string, name: string, target: string, windowed = false): string {
  const script = given(name, 'The name of the program');
  if (!/^[\w.-]+$/.test(script)) {
    throw new Error(`There is no program called ${script}: a name holds letters, digits, -, _ and dots.`);
  }
  const called = parted(given(target, 'The function it calls'));
  if (!TARGET.test(called) || !called.includes(':')) {
    throw new Error(`${called} is no function of a module, as atlas.cli:main.`);
  }
  const other = [PROJECT, windowed ? SCRIPTS : WINDOWED, script];
  return withValue(cleared(text, other), [PROJECT, windowed ? WINDOWED : SCRIPTS, script], tomlText(called));
}
/** Takes a program away. */
export function removeScript(text: string, name: string): string {
  const read = readPyproject(text).scripts.find(one => one.name === name);
  if (!read) {
    throw new Error(`The project installs no program ${name}.`);
  }
  return withoutPath(text, [PROJECT, read.windowed ? WINDOWED : SCRIPTS, name]);
}
