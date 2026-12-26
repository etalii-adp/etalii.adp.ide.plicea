/* Reads a pyproject.toml into its project, its workspace and its dependencies. */
import {
  FIELDS,
  type PyprojectFinding,
  type PythonDependency,
  type PythonField,
  type PythonFields,
  type PythonScript,
  type PythonSource,
  type PythonUse,
} from './python-fields';
import { areVersions, isPythonName, readRequirement, sameName } from '../requirement';
import {
  type TomlNode,
  type TomlValue,
  booleanOf,
  nodeOf,
  placeIn,
  stringOf,
  stringsOf,
} from '../../../library-toml/0.0.1/public';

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

export const PROJECT = 'project';
const GROUPS = 'dependency-groups';
const EXTRAS = 'optional-dependencies';
export const WORKSPACE = ['tool', 'uv', 'workspace'];
export const UV_SOURCES = ['tool', 'uv', 'sources'];
export const SCRIPTS = 'scripts';
export const WINDOWED = 'gui-scripts';
/* a version (PEP 440), as 1.2.0, 2026.1rc1 or 1.0.dev3+local */
const VERSION =
  /^v?(?:\d+!)?\d+(?:\.\d+)*(?:[-_.]?(?:a|b|c|rc|alpha|beta|pre|preview)[-_.]?\d*)?(?:-\d+|[-_.]?(?:post|rev|r)[-_.]?\d*)?(?:[-_.]?dev[-_.]?\d*)?(?:\+[a-z0-9]+(?:[-_.][a-z0-9]+)*)?$/i;
/* a function with no space around its colon */
export const parted = (target: string): string =>
  target
    .split(':')
    .map(part => part.trim())
    .join(':');
/** The function a script calls, as package.module:function, without the extras that once could be after it. */
export const calledBy = (target: string): string =>
  parted(target.endsWith(']') && target.includes('[') ? target.slice(0, target.indexOf('[')) : target);
export const TARGET =
  /^[\p{XID_Start}_][\p{XID_Continue}]*(?:\.[\p{XID_Start}_][\p{XID_Continue}]*)*(?::[\p{XID_Start}_][\p{XID_Continue}.]*)?$/u;

/* where a use is written */
export const pathOfUse = (use: PythonUse): string[] =>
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
export class Reading {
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
export function refusedField(field: PythonField, value: string): string | undefined {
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
