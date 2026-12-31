/* What the agent statements of the Python solution and the Python project share (src/core/platform/service/agent.ts): the
   pyproject.toml in words, and the functions that change its fields, its dependencies and its programs as the pages of
   both designers do, through the same changes of pyproject.ts, with what each function tells the agent beside it. Every
   parameter is of its own type, and each change answers what it did and what is wrong afterwards. Nothing here reads a
   disk; installing, compiling, testing and running are calls of the service (calls.ts). */
import type {
  AgentDone,
  AgentFunction,
  AgentFunctionMeta,
  AgentParameter,
} from '../../../../../../core/platform/service/agent';
import { agentFunction as fn, textArg, textsArg } from '../../../../../../core/platform/service/agent-kit';
import {
  FIELDS,
  SOURCES,
  type PythonDependency,
  type PythonSource,
  type PythonUse,
} from '../../pyproject/python-fields';
import {
  moveDependency,
  readPyproject,
  removeDependency,
  removeScript,
  setDependency,
  setField,
  setScript,
} from '../../pyproject';
import { useOf, type Pyproject } from '../../pyproject/reading';
import { sameName } from '../../requirement';

type Doc = string;
type Args = Readonly<Record<string, unknown>>;

const PACKAGE: AgentParameter = {
  type: 'string',
  minLength: 1,
  maxLength: 200,
  description: 'A package by its name, as httpx or numpy.',
};
const USE: AgentParameter = {
  type: 'string',
  minLength: 1,
  maxLength: 200,
  description:
    'What it is needed for: run, group:dev for those who work on the project (any group by its name), or extra:plot for an extra by its name; run where none is given.',
};

const SOURCE_WORDS: Readonly<Record<PythonSource, string>> = {
  index: '',
  workspace: 'from the workspace',
  path: 'in',
  git: 'at',
  address: 'from',
};
/** Where a dependency comes from, in words. */
export const sourceSaid = (one: PythonDependency): string =>
  [
    one.extras.length ? `with ${one.extras.join(' and ')}` : '',
    one.versions,
    SOURCE_WORDS[one.source],
    one.from,
    one.marker ? `where ${one.marker}` : '',
  ]
    .filter(Boolean)
    .join(' ');
const listSaid = (all: readonly PythonDependency[]): string =>
  all.map(one => `${one.name} ${sourceSaid(one)}`.trim()).join(', ') || 'none';

/** The project in words, as the agent reads it. */
export function projectSaid(read: Pyproject): string[] {
  const { fields, uses, dependencies, scripts } = read;
  const said = fields
    ? [
        `Project ${fields.name ?? '(no name)'}: ${FIELDS.flatMap(one => (fields[one] === undefined || one === 'name' ? [] : [`${one} ${fields[one]}`])).join(', ') || 'nothing more'}${read.packaged ? '' : '; it is not installed as a package, having no [build-system]'}.`,
      ]
    : [];
  return [
    ...said,
    ...(uses.length
      ? [
          `Dependencies: ${uses.map(use => `${use}: ${listSaid(dependencies.filter(one => one.use === use))}`).join('; ')}.`,
        ]
      : []),
    ...(fields
      ? [`Programs it installs: ${scripts.map(one => `${one.name} (${one.target})`).join(', ') || 'none'}.`]
      : []),
  ];
}
/** The workspace in words, as the agent reads it. */
export const workspaceSaid = (read: Pyproject): string[] =>
  read.workspace
    ? [
        `Members: ${read.workspace.members.map(one => one.path).join(', ') || 'none'}.${read.workspace.exclude.length ? ` Left out: ${read.workspace.exclude.join(', ')}.` : ''}`,
      ]
    : ['It has no [tool.uv.workspace], so it holds no projects but its own.'];
/** What is wrong with the file, in words; nothing where nothing is. */
export const problemsSaid = (read: Pyproject): string[] =>
  read.findings.length ? [`Problems: ${read.findings.map(one => `line ${one.line}: ${one.message}`).join(' ')}`] : [];

/** A change of the text, said with what is wrong afterwards. */
export function changed(label: string, text: string, said: string): AgentDone<Doc> {
  const errors = readPyproject(text).findings.filter(one => one.severity === 'error');
  return {
    said: errors.length ? `${said} Problems now: ${errors.map(one => one.message).join(' ')}` : said,
    document: text,
    label,
  };
}

const given = (args: Args, name: string): string | undefined => {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new Error(`${name} is a text.`);
  }
  return value;
};
const useIn = (args: Args, name = 'use'): PythonUse => {
  const said = given(args, name);
  const use = said === undefined ? 'run' : useOf(said);
  if (!use) {
    throw new Error(`${name} is run, extra: with the name of an extra, or group: with that of a group.`);
  }
  return use;
};

/** The function that sets a field of the project. */
export const fieldFunction = (): AgentFunction<Doc> =>
  fn(
    'set_project_field',
    'Sets a field of the project; an empty value takes it away, but for its name and its version.',
    {
      field: { type: 'string', enum: [...FIELDS], description: `What is set: ${FIELDS.join(', ')}.` },
      value: {
        type: 'string',
        maxLength: 400,
        description:
          'Its value: a version as 1.2.0 for version, the versions of Python that fit as >=3.12 for requires-python, a path as README.md for readme, an SPDX expression as Apache-2.0 for license.',
      },
    },
    ['field', 'value'],
    (doc, args) => {
      const field = FIELDS.find(one => one === args.field);
      if (!field) {
        throw new Error(`field is one of ${FIELDS.join(', ')}.`);
      }
      const value = given(args, 'value') ?? '';
      return changed(`Set ${field}`, setField(doc, field, value), `Its ${field} is ${value.trim() || 'gone'}.`);
    },
  );

/** The functions that change what a project, or a solution for those who work on it, depends on. */
export const dependencyFunctions = (): ReadonlyArray<AgentFunction<Doc>> => [
  fn(
    'set_dependency',
    'Adds a package it depends on, or changes what is given of one it has; what is left out stays.',
    {
      package: PACKAGE,
      versions: {
        type: 'string',
        maxLength: 200,
        description: 'The versions that fit, as >=0.28 or >=1.2,<3; empty takes them away.',
      },
      extras: {
        type: 'array',
        items: { type: 'string', minLength: 1, maxLength: 100 },
        maxItems: 50,
        description: 'The extras of the package that are asked for, as standard; an empty list takes them away.',
      },
      marker: {
        type: 'string',
        maxLength: 400,
        description: 'Where it is needed, as sys_platform == "win32"; empty takes that away.',
      },
      source: {
        type: 'string',
        enum: [...SOURCES],
        description:
          'Where it comes from: index (PyPI), workspace (a project of the same solution), path (a folder), git (a repository) or address (an archive).',
      },
      from: {
        type: 'string',
        maxLength: 400,
        description: 'The folder, the address of the git repository or that of the archive, for a source of that kind.',
      },
      use: USE,
    },
    ['package'],
    (doc, args) => {
      const name = textArg(args, 'package');
      const use = useIn(args);
      const source = SOURCES.find(one => one === args.source);
      if (args.source !== undefined && args.source !== null && !source) {
        throw new Error(`source is one of ${SOURCES.join(', ')}.`);
      }
      const text = setDependency(doc, use, name, {
        versions: given(args, 'versions'),
        extras: args.extras === undefined || args.extras === null ? undefined : textsArg(args, 'extras'),
        marker: given(args, 'marker'),
        source,
        from: given(args, 'from'),
      });
      const now = readPyproject(text).dependencies.find(
        one => one.use === use && sameName(one.name) === sameName(name),
      );
      return changed(
        'Set dependency',
        text,
        `It depends on ${`${name} ${now ? sourceSaid(now) : ''}`.trim()}${use === 'run' ? '' : ` in ${use}`}. Install it for the change to hold.`,
      );
    },
  ),
  fn(
    'move_dependency',
    'Moves a package it depends on to another use, as from run to group:dev.',
    {
      package: PACKAGE,
      use: USE,
      to: { ...USE, description: 'The use it is moved to, as run, group:dev or extra:plot.' },
    },
    ['package', 'to'],
    (doc, args) => {
      const name = textArg(args, 'package');
      const to = useIn(args, 'to');
      return changed('Move dependency', moveDependency(doc, name, useIn(args), to), `${name} is in ${to}.`);
    },
  ),
  fn(
    'remove_dependency',
    'Takes away a package it depends on.',
    { package: PACKAGE, use: USE },
    ['package'],
    (doc, args) => {
      const name = textArg(args, 'package');
      return changed('Remove dependency', removeDependency(doc, useIn(args), name), `${name} is gone.`);
    },
  ),
];

const SCRIPT: AgentParameter = {
  type: 'string',
  minLength: 1,
  maxLength: 100,
  description: 'The name the program is started by, as atlas-forecast.',
};
/** The functions that change the programs a project installs. */
export const scriptFunctions = (): ReadonlyArray<AgentFunction<Doc>> => [
  fn(
    'set_program',
    'Adds a program the project installs, or sets the function it calls.',
    {
      program: SCRIPT,
      calls: {
        type: 'string',
        minLength: 3,
        maxLength: 200,
        description: 'The function it calls, by its module and its name, as atlas_forecast.cli:main.',
      },
      windowed: {
        type: 'boolean',
        description:
          'Whether it opens windows of its own, so that Windows shows no console beside it; false where none is given.',
      },
    },
    ['program', 'calls'],
    (doc, args) => {
      const name = textArg(args, 'program');
      const calls = textArg(args, 'calls');
      return changed('Set program', setScript(doc, name, calls, args.windowed === true), `${name} calls ${calls}.`);
    },
  ),
  fn('remove_program', 'Takes away a program the project installs.', { program: SCRIPT }, ['program'], (doc, args) => {
    const name = textArg(args, 'program');
    return changed('Remove program', removeScript(doc, name), `${name} is gone.`);
  }),
];

/** What each of those functions tells the agent beside its name, description and parameters. */
export const projectMeta = {
  set_project_field: {
    title: 'Set a field of a Python project',
    effect: { does: 'changes', repeatable: true },
    examples: [{ field: 'version', value: '1.1.0' }],
  },
  set_dependency: {
    title: 'Add or change a Python dependency',
    effect: { does: 'changes', repeatable: true },
    when: 'Use it to depend on a package of PyPI by its versions, or on another project of the solution with the source workspace.',
    examples: [
      { package: 'httpx', versions: '>=0.28' },
      { package: 'pytest', versions: '>=8', use: 'group:dev' },
      { package: 'atlas-readings', source: 'workspace' },
    ],
  },
  move_dependency: {
    title: 'Move a Python dependency to another use',
    effect: { does: 'changes' },
    examples: [{ package: 'pytest', to: 'group:dev' }],
  },
  remove_dependency: { title: 'Remove a Python dependency', effect: { does: 'removes' } },
  set_program: {
    title: 'Add or change a program a Python project installs',
    effect: { does: 'changes', repeatable: true },
    examples: [{ program: 'atlas-forecast', calls: 'atlas_forecast.cli:main' }],
  },
  remove_program: { title: 'Remove a program a Python project installs', effect: { does: 'removes' } },
} as const satisfies Readonly<Record<string, AgentFunctionMeta>>;
