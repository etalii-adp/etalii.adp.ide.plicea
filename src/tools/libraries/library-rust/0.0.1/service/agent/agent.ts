/* What the agent statements of the Rust solution and the Rust project share (src/core/platform/service/agent.ts): the
   Cargo.toml in words, and the functions that change its fields and its dependencies as the pages of both designers do,
   through the same changes of cargo-toml.ts, with what each function tells the agent beside it. Every parameter is of
   its own type, and each change answers what it did and what is wrong afterwards. Nothing here reads a disk; building,
   testing and running are a person's, from the title bar and the bar of either designer. */
import type {
  AgentDone,
  AgentFunction,
  AgentFunctionMeta,
  AgentParameter,
} from '../../../../../../core/platform/service/agent';
import { agentFunction as fn, textArg, textsArg } from '../../../../../../core/platform/service/agent-kit';
import {
  FIELDS,
  SHARED_FIELDS,
  USES,
  type CargoDependency,
  type CargoField,
  type CargoFields,
} from '../../cargo-fields';
import { readCargoToml, type CargoToml } from '../../read-cargo-toml';
import {
  removeDependency,
  setDependency,
  setField,
  type CargoOwner,
  type CargoPlace,
  type DependencyChange,
} from '../../cargo-toml';

type Doc = string;

/** The name of a crate, as a parameter of a function. */
const CRATE: AgentParameter = {
  type: 'string',
  minLength: 1,
  maxLength: 64,
  description: 'A crate by its name, as serde or tokio.',
};

const fieldsSaid = (fields: CargoFields): string =>
  FIELDS.flatMap(one => (fields[one] === undefined || one === 'name' ? [] : [`${one} ${fields[one]}`])).join(', ');
/** Where a dependency comes from, in words. */
export const sourceSaid = (one: CargoDependency): string =>
  [
    one.inherited ? 'from the workspace' : one.version,
    one.path ? `in ${one.path}` : '',
    one.git ? `at ${one.git}` : '',
    one.features.length ? `with ${one.features.join(' and ')}` : '',
    one.optional ? 'optional' : '',
    one.platform ? `on ${one.platform}` : '',
  ]
    .filter(Boolean)
    .join(' ');
const dependenciesSaid = (all: readonly CargoDependency[]): string =>
  all.map(one => `${one.name} ${sourceSaid(one)}`).join(', ') || 'none';

/** The package in words, as the agent reads it. */
export function crateSaid(read: CargoToml): string[] {
  const own = read.package;
  if (!own) {
    return [];
  }
  return [
    `Package ${own.fields.name ?? '(no name)'}: ${fieldsSaid(own.fields) || 'nothing more'}${own.inherited.length ? `; from the workspace: ${own.inherited.join(', ')}` : ''}.`,
    `Dependencies to run: ${dependenciesSaid(read.dependencies.filter(one => one.use === 'run'))}. To test: ${dependenciesSaid(read.dependencies.filter(one => one.use === 'test'))}. To build: ${dependenciesSaid(read.dependencies.filter(one => one.use === 'build'))}.`,
    `Features: ${read.features.map(one => `${one.name} (${one.enables.join(', ') || 'nothing more'})`).join('; ') || 'none'}.`,
  ];
}
/** The workspace in words, as the agent reads it. */
export function workspaceSaid(read: CargoToml): string[] {
  const own = read.workspace;
  if (!own) {
    return ['It has no [workspace], so it holds no crates but its own.'];
  }
  return [
    `Members: ${own.members.map(one => one.path).join(', ') || 'none'}.${own.exclude.length ? ` Left out: ${own.exclude.join(', ')}.` : ''} Resolver: ${own.resolver || 'none named'}.`,
    `What its crates take of it: ${fieldsSaid(own.fields) || 'no fields'}. Its dependencies: ${dependenciesSaid(own.dependencies)}.`,
  ];
}
/** What is wrong with the file, in words; nothing where nothing is. */
export const problemsSaid = (read: CargoToml): string[] =>
  read.findings.length ? [`Problems: ${read.findings.map(one => `line ${one.line}: ${one.message}`).join(' ')}`] : [];

/** A change of the text, said with what is wrong afterwards. */
export function changed(label: string, text: string, said: string): AgentDone<Doc> {
  const errors = readCargoToml(text).findings.filter(one => one.severity === 'error');
  return {
    said: errors.length ? `${said} Problems now: ${errors.map(one => one.message).join(' ')}` : said,
    document: text,
    label,
  };
}

/** One of a list of words, as an argument gives it. */
export function oneOf<T extends string>(args: Readonly<Record<string, unknown>>, name: string, among: readonly T[]): T {
  const value = among.find(one => one === args[name]);
  if (value === undefined) {
    throw new Error(`${name} is one of ${among.join(', ')}.`);
  }
  return value;
}
const given = (args: Readonly<Record<string, unknown>>, name: string): string | undefined => {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new Error(`${name} is a text.`);
  }
  return value;
};
const flag = (args: Readonly<Record<string, unknown>>, name: string): boolean | undefined => {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== 'boolean') {
    throw new Error(`${name} is true or false.`);
  }
  return value;
};

/** The function that sets a field: of the package, or of what a workspace gives its crates. */
export function fieldFunction(owner: CargoOwner): AgentFunction<Doc> {
  const fields: readonly CargoField[] = owner === 'package' ? FIELDS : SHARED_FIELDS;
  return fn(
    owner === 'package' ? 'set_package_field' : 'set_shared_field',
    owner === 'package'
      ? 'Sets a field of the package; an empty value takes it away, but for its name.'
      : 'Sets a field the workspace gives the crates that take it (workspace.package); an empty value takes it away.',
    {
      field: { type: 'string', enum: [...fields], description: `What is set: ${fields.join(', ')}.` },
      value: {
        type: 'string',
        maxLength: 400,
        description:
          'Its value: a semantic version as 1.2.0 for version, 2024, 2021, 2018 or 2015 for edition, the oldest version of Rust it is built with as 1.85 for rust-version, an SPDX expression as Apache-2.0 for license.',
      },
    },
    ['field', 'value'],
    (doc, args) => {
      const field = oneOf(args, 'field', fields);
      const value = given(args, 'value') ?? '';
      return changed(`Set ${field}`, setField(doc, owner, field, value), `Its ${field} is ${value.trim() || 'gone'}.`);
    },
  );
}

/** The functions that change dependencies: those of the package by their use, or those of a workspace. */
export function dependencyFunctions(owner: CargoOwner): ReadonlyArray<AgentFunction<Doc>> {
  const own = owner === 'package';
  const use: Readonly<Record<string, AgentParameter>> = own
    ? {
        use: {
          type: 'string',
          enum: [...USES],
          description:
            'What it is needed for: run (dependencies), test (dev-dependencies) or build (build-dependencies); run where none is given.',
        },
      }
    : {};
  const placeOf = (args: Readonly<Record<string, unknown>>): CargoPlace =>
    !own ? 'workspace' : args.use === undefined || args.use === null ? 'run' : oneOf(args, 'use', USES);
  return [
    fn(
      own ? 'set_dependency' : 'set_shared_dependency',
      own
        ? 'Adds a crate the package depends on, or changes what is given of one it has; what is left out stays.'
        : 'Adds a crate to the dependencies of the workspace, which its crates take with from_workspace, or changes what is given of one; what is left out stays.',
      {
        crate: CRATE,
        versions: {
          type: 'string',
          maxLength: 200,
          description: 'The versions that fit, as 1.0 or >=1.2, <3; empty takes them away.',
        },
        path: {
          type: 'string',
          maxLength: 400,
          description: 'The folder it is in, from the folder of this Cargo.toml, as ../meter-readings.',
        },
        git: { type: 'string', maxLength: 400, description: 'The address of the git repository it is in.' },
        ...(own
          ? {
              from_workspace: {
                type: 'boolean',
                description: 'Whether the dependencies of the workspace say where it comes from.',
              },
            }
          : {}),
        features: {
          type: 'array',
          items: { type: 'string', minLength: 1, maxLength: 100 },
          maxItems: 100,
          description: 'The features of the crate that are turned on, as derive; an empty list takes them away.',
        },
        ...(own ? { optional: { type: 'boolean', description: 'Whether only a feature brings it.' } } : {}),
        ...use,
      },
      ['crate'],
      (doc, args) => {
        const name = textArg(args, 'crate');
        const change: DependencyChange = {
          version: given(args, 'versions'),
          path: given(args, 'path'),
          git: given(args, 'git'),
          inherited: own ? flag(args, 'from_workspace') : undefined,
          optional: own ? flag(args, 'optional') : undefined,
          features: args.features === undefined || args.features === null ? undefined : textsArg(args, 'features'),
        };
        const place = placeOf(args);
        const text = setDependency(doc, place, name, change);
        const read = readCargoToml(text);
        const now = (own ? read.dependencies : (read.workspace?.dependencies ?? [])).find(
          one => one.name === name && one.platform === undefined && (!own || one.use === place),
        );
        return changed(
          'Set dependency',
          text,
          `${own ? 'It depends on' : 'The workspace has'} ${name}${now ? ` ${sourceSaid(now)}` : ''}${place === 'test' || place === 'build' ? ` to ${place}` : ''}.`,
        );
      },
    ),
    fn(
      own ? 'remove_dependency' : 'remove_shared_dependency',
      own ? 'Takes away a crate the package depends on.' : 'Takes a crate out of the dependencies of the workspace.',
      { crate: CRATE, ...use },
      ['crate'],
      (doc, args) => {
        const name = textArg(args, 'crate');
        return changed('Remove dependency', removeDependency(doc, placeOf(args), name), `${name} is gone.`);
      },
    ),
  ];
}

/** What each of those functions tells the agent beside its name, description and parameters. */
export const packageMeta: Readonly<Record<string, AgentFunctionMeta>> = {
  set_package_field: {
    title: 'Set a field of a Rust package',
    effect: { does: 'changes', repeatable: true },
    examples: [{ field: 'version', value: '1.1.0' }],
  },
  set_dependency: {
    title: 'Add or change a dependency of a Rust package',
    effect: { does: 'changes', repeatable: true },
    when: 'Use it to depend on a crate of crates.io by its versions, on one beside it by its path, or on one the workspace has with from_workspace.',
    examples: [
      { crate: 'serde', versions: '1.0', features: ['derive'] },
      { crate: 'meter-readings', path: '../meter-readings' },
    ],
  },
  remove_dependency: { title: 'Remove a dependency of a Rust package', effect: { does: 'removes' } },
};
export const workspaceMeta: Readonly<Record<string, AgentFunctionMeta>> = {
  set_shared_field: {
    title: 'Set a field a Rust workspace gives its crates',
    effect: { does: 'changes', repeatable: true },
    examples: [{ field: 'edition', value: '2024' }],
  },
  set_shared_dependency: {
    title: 'Add or change a dependency of a Rust workspace',
    effect: { does: 'changes', repeatable: true },
    when: 'Use it so that the crates of the workspace depend on one version of a crate.',
    examples: [{ crate: 'serde', versions: '1.0', features: ['derive'] }],
  },
  remove_shared_dependency: { title: 'Remove a dependency of a Rust workspace', effect: { does: 'removes' } },
};
