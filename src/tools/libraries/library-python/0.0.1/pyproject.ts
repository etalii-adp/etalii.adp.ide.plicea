/* A pyproject.toml as the tools of Python read it (https://packaging.python.org/en/latest/specifications/pyproject-toml),
   read with where each part is written, so that what is wrong is said on its line: the project with its fields, its
   dependencies to run, its extras and its groups (PEP 735), the programs it installs, and, as uv reads them
   (https://docs.astral.sh/uv/concepts/projects/workspaces), the workspace with the folders of its projects and where a
   dependency comes from when an index does not have it. It is changed as `uv add` and a person change it, by splices of
   library-toml, so that nothing but the change shows in a diff. */
import {
  PROJECT,
  type Pyproject,
  type PythonWorkspace,
  Reading,
  SCRIPTS,
  TARGET,
  UV_SOURCES,
  WINDOWED,
  WORKSPACE,
  parted,
  pathOfUse,
  refusedField,
} from './pyproject/reading';
import {
  nodeOf,
  placeIn,
  readToml,
  stringsOf,
  tomlText,
  withListed,
  withTextFor,
  withValue,
  withoutPath,
  withoutText,
} from '../../library-toml/0.0.1/public';
import type { PythonDependency, PythonField, PythonSource, PythonUse } from './pyproject/python-fields';
import { areVersions, isPythonName, readRequirement, requirementText, sameName } from './requirement';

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
  readonly versions?: string | undefined;
  readonly extras?: readonly string[] | undefined;
  readonly marker?: string | undefined;
  readonly source?: PythonSource | undefined;
  /* the folder, the git repository or the address it comes from, where the source is one of those */
  readonly from?: string | undefined;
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
