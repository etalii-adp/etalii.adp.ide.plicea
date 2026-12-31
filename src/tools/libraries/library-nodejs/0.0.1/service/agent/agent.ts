/* What the agent statements of the Node.js solution and the Node.js project share (src/core/platform/service/agent.ts):
   the package.json in words, and the functions that change its name, version and description, its scripts and its
   dependencies as the pages of both designers do, through the same changes of package-json.ts, with what each function tells the
   agent beside it. Every parameter is of its own type, and each change answers what it did and what is wrong afterwards.
   Nothing here reads a disk; installing, building, testing and running are a person's, from the title bar and the
   designers. */
import type {
  AgentDone,
  AgentFunction,
  AgentFunctionMeta,
  AgentParameter,
} from '../../../../../../core/platform/service/agent';
import { agentFunction as fn, textArg } from '../../../../../../core/platform/service/agent-kit';
import {
  FIELDS,
  removeDependency,
  removeScript,
  setDependency,
  setField,
  setScript,
  type PackageField,
} from '../../package-json';
import { readPackageJson } from '../../read-package-json';
import type { PackageJson } from '../../package-shapes';

type Doc = string;

const SCRIPT: AgentParameter = {
  type: 'string',
  minLength: 1,
  maxLength: 200,
  description: 'The name of a script, as build, start or test.',
};
const DEPENDENCY: AgentParameter = {
  type: 'string',
  minLength: 1,
  maxLength: 214,
  description: 'A package of npm by its name, as typescript or @types/node.',
};

/** The package.json in words, as the agent reads it; what holds of a solution alone is said by its own describe. */
export function packageSaid(read: PackageJson): string[] {
  const lines = [
    `Package ${read.name || '(no name)'}${read.version ? ` ${read.version}` : ''}${read.private ? ', private' : ''}, of ${read.type === 'module' ? 'ES modules' : 'CommonJS'}${read.description ? `: ${read.description}` : '.'}`,
    `Scripts: ${read.scripts.map(one => `${one.name} (${one.command})`).join('; ') || 'none'}.`,
    `Dependencies: ${
      read.dependencies
        .filter(one => !one.dev)
        .map(one => `${one.name} ${one.range}`)
        .join(', ') || 'none'
    }. Development dependencies: ${
      read.dependencies
        .filter(one => one.dev)
        .map(one => `${one.name} ${one.range}`)
        .join(', ') || 'none'
    }.`,
  ];
  if (read.findings.length) {
    lines.push(`Problems: ${read.findings.map(one => `line ${one.line}: ${one.message}`).join(' ')}`);
  }
  return lines;
}

/** A change of the text, said with what is wrong afterwards. */
export function changed(label: string, text: string, said: string): AgentDone<Doc> {
  const errors = readPackageJson(text).findings.filter(one => one.severity === 'error');
  return {
    said: errors.length ? `${said} Problems now: ${errors.map(one => one.message).join(' ')}` : said,
    document: text,
    label,
  };
}

const fieldOf = (args: Readonly<Record<string, unknown>>): PackageField => {
  const field = args.field;
  if (typeof field !== 'string' || !(FIELDS as readonly string[]).includes(field)) {
    throw new Error(`field is one of ${FIELDS.join(', ')}.`);
  }
  return field as PackageField;
};

/** The functions that change a package.json as the pages Package, Scripts and Dependencies do. */
export const packageFunctions: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'set_package_field',
    'Sets the name, version or description of the package; an empty description takes it away.',
    {
      field: { type: 'string', enum: [...FIELDS], description: 'What is set: name, version or description.' },
      value: {
        type: 'string',
        maxLength: 400,
        description: 'Its value: a name of npm in lower case, a semantic version as 1.2.0, or any text.',
      },
    },
    ['field', 'value'],
    (doc, args) => {
      const field = fieldOf(args);
      if (typeof args.value !== 'string') {
        throw new Error('value is a text.');
      }
      return changed(
        `Set ${field}`,
        setField(doc, field, args.value),
        `Its ${field} is ${args.value.trim() || 'gone'}.`,
      );
    },
  ),
  fn(
    'set_script',
    'Adds a script to the package, or changes the command of one it has.',
    {
      script: SCRIPT,
      command: {
        type: 'string',
        minLength: 1,
        maxLength: 1000,
        description: 'The command it runs, as tsc -b or node src/main.ts.',
      },
    },
    ['script', 'command'],
    (doc, args) => {
      const name = textArg(args, 'script');
      const command = textArg(args, 'command');
      return changed('Set script', setScript(doc, name, command), `The script ${name} runs ${command}.`);
    },
  ),
  fn('remove_script', 'Takes a script of the package away.', { script: SCRIPT }, ['script'], (doc, args) => {
    const name = textArg(args, 'script');
    return changed('Remove script', removeScript(doc, name), `The script ${name} is gone.`);
  }),
  fn(
    'set_dependency',
    'Adds a package the package depends on, or changes the versions of one, among its dependencies or, where only its development needs it, its devDependencies. Install puts it in node_modules.',
    {
      dependency: DEPENDENCY,
      versions: {
        type: 'string',
        minLength: 1,
        maxLength: 200,
        description: 'The versions that fit, as ^5.7.0, ~1.2.3 or *.',
      },
      development: { type: 'boolean', description: 'Whether only its development needs it (devDependencies).' },
    },
    ['dependency', 'versions'],
    (doc, args) => {
      const name = textArg(args, 'dependency');
      const range = textArg(args, 'versions');
      const dev = args.development === true;
      return changed(
        'Set dependency',
        setDependency(doc, name, range, dev),
        `It depends on ${name} ${range}${dev ? ' to be developed' : ''}.`,
      );
    },
  ),
  fn(
    'remove_dependency',
    'Takes away a package the package depends on.',
    { dependency: DEPENDENCY },
    ['dependency'],
    (doc, args) => {
      const name = textArg(args, 'dependency');
      return changed('Remove dependency', removeDependency(doc, name), `It no longer depends on ${name}.`);
    },
  ),
];

/** What each of those functions tells the agent beside its name, description and parameters. */
export const packageMeta: Readonly<Record<string, AgentFunctionMeta>> = {
  set_package_field: {
    title: 'Set the name, version or description of a package',
    effect: { does: 'changes', repeatable: true },
    examples: [{ field: 'version', value: '1.1.0' }],
  },
  set_script: {
    title: 'Add or change a script of a package',
    effect: { does: 'changes', repeatable: true },
    examples: [{ script: 'start', command: 'node src/main.ts' }],
  },
  remove_script: { title: 'Remove a script of a package', effect: { does: 'removes' } },
  set_dependency: {
    title: 'Add or change a dependency of a package',
    effect: { does: 'changes', repeatable: true },
    when: 'Use it to depend on a package of npm; development true where only building or testing needs it.',
    examples: [{ dependency: 'typescript', versions: '^5.7.0', development: true }],
  },
  remove_dependency: { title: 'Remove a dependency of a package', effect: { does: 'removes' } },
};
