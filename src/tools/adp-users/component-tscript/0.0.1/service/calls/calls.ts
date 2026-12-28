/* What the agent a person set may ask of a component (etalii.adp spec 124, contracts/agent.md): what the last check of
   its types found and what its last build came to; and what its page asks: whether it can be built here, installing its
   packages, building it and stopping that, which are the calls of a Node.js project (library-nodejs) on the package.json
   in its folder. Nothing here starts by itself: a person presses Install or Build, or the agent builds. */
import { nodeCalls, nodeOf, readPackageJson, type Built } from '../../../../../libraries/library-nodejs/0.0.1/public';
import { tool as declared } from '../../tool';
import type { ToolCall, ToolCalls } from '../../../../../../core/platform/service/tool-call';
import type { ToolChecked, ToolServiceHost } from '../../../../../../core/platform/service/tool-service';
import { builtSaid } from '../../../../../ide/ide-debug/0.0.1/public';

/* how long a check that is under way is waited for */
const PATIENCE_MS = 30_000;
/* how many findings are told where the agent asks for no number */
const TOLD = 50;

const counted = (count: number, one: string): string => `${count} ${one}${count === 1 ? '' : 's'}`;

/* what a check came to, in words, with no more findings than were asked for */
function said(checked: ToolChecked | undefined, most: number): string {
  if (!checked) {
    return 'The types of this component are not checked here.';
  }
  const { state, errors, warnings, missing, by, findings } = checked;
  if (state === 'off') {
    return 'The types are not checked: "Check types" of the TypeScript component is off in the settings of the project.';
  }
  if (state === 'failed') {
    return ['The types could not be checked.', ...findings.map(one => one.message)].join('\n');
  }
  const running = state === 'checked' ? [] : ['The types are still being checked. Ask again in a moment.'];
  if (!by) {
    return running[0] ?? 'There is no TypeScript file in this component yet, so nothing was checked.';
  }
  const listed = findings.slice(0, most).map(({ path, line, column, code, severity, message }) => {
    const place = [path, line, column].filter(Boolean).join(':');
    return `- ${place ? `${place} ` : ''}${severity}${code ? ` ${code}` : ''}: ${message}`;
  });
  return [
    ...running,
    `${running.length ? 'The check before this one, by' : 'Checked by'} ${by}: ${counted(errors, 'error')}, ${counted(warnings, 'warning')}.`,
    ...(missing.length
      ? [
          `No types were found for ${missing.join(', ')}: what the code uses of ${missing.length === 1 ? 'it' : 'them'} is not checked.`,
        ]
      : []),
    ...listed,
    ...(findings.length > most ? [`${findings.length - most} more are not listed.`] : []),
  ].join('\n');
}

/* what the last build of each component came to, by its project and its id, for as long as the service runs */
const builds = new Map<string, Built>();
const keyOf = (host: ToolServiceHost): string => `${host.project}/${host.item}`;

/** What the agent is answered: the last check of the types, and the last build where there was one. */
interface Known {
  readonly checked?: ToolChecked | undefined;
  readonly built?: Built | undefined;
}

const check: ToolCall<{ most?: number }, Known> = {
  title: 'Read what the check of the types and the last build found',
  arguments: {
    type: 'object',
    properties: {
      most: {
        type: 'integer',
        description: `The most errors and warnings to list, ${TOLD} where none is given.`,
        minimum: 1,
        maximum: 200,
      },
    },
  },
  run: async (_, host) => ({ checked: await host.checked?.(PATIENCE_MS), built: builds.get(keyOf(host)) }),
  agent: {
    family: 'typescript_component',
    description:
      'Says what the TypeScript compiler finds wrong in a component: how many errors and warnings, each with its file, line, column, code and message, and the packages whose types are missing. Waits for a check that is under way. Says what the last build came to as well, where there was one.',
    meta: {
      title: 'Check the types',
      effect: { does: 'reads' },
      when: 'Use it after a change to the code of a TypeScript component, to find out whether it still compiles.',
      examples: [{ most: 20 }],
    },
    said: ({ checked, built }, { most = TOLD }) =>
      [said(checked, most), ...(built ? [`The last build: ${builtSaid(built, 'the component')}`] : [])].join('\n\n'),
  },
};

/** Why a component cannot be installed or built here, in one line, and whether a setting of Node.js would help; without
    a line it can. */
export interface Buildable {
  readonly why?: string;
  readonly settings?: boolean;
}

/* why the packages of a component cannot be installed, or it cannot be built, without starting a program to find out */
async function buildable(host: ToolServiceHost, doing: 'install' | 'build'): Promise<Buildable> {
  if (!host.offered.processes) {
    return { why: 'Building needs Plicea on your own computer' };
  }
  const folder = host.where?.fixed ? undefined : host.where?.file;
  if (folder === undefined) {
    return { why: 'It is linked at a fixed version and cannot be changed' };
  }
  const io = host.io(declared);
  const text = await io.files.read(`${folder}${folder.includes('\\') ? '\\' : '/'}package.json`).then(
    bytes => new TextDecoder().decode(bytes),
    () => undefined,
  );
  if (text === undefined) {
    return { why: 'A component is built by a package.json of its own' };
  }
  if (doing === 'build' && !readPackageJson(text).scripts.some(one => one.name === 'build')) {
    return { why: 'Add a script called build to its package.json' };
  }
  const { command } = await nodeOf(host, declared).catch(() => ({ command: '' }));
  return command && (command !== 'node' || (await io.locate('node')))
    ? {}
    : { why: 'Node.js was not found', settings: true };
}

const node = nodeCalls(declared, {
  solution: false,
  folder: true,
  what: 'the component',
  family: 'typescript_component',
}) as Readonly<Record<'install' | 'build' | 'stop', ToolCall<Record<string, never>, Built>>>;

/* the same call, refused in the words of the page where it cannot be done here */
const refusedFirst =
  (doing: 'install' | 'build'): ToolCall<Record<string, never>, Built>['run'] =>
  async (args, host) => {
    const { why } = await buildable(host, doing);
    if (why) {
      throw new Error(`${why}.`);
    }
    return node[doing].run(args, host);
  };
const install: ToolCall<Record<string, never>, Built> = { ...node.install, run: refusedFirst('install') };
const build: ToolCall<Record<string, never>, Built> = {
  ...node.build,
  async run(args, host) {
    const built = await refusedFirst('build')(args, host);
    builds.set(keyOf(host), built);
    return built;
  },
};
/** Whether its packages can be installed here, and whether it can be built. */
export interface Possible {
  readonly install: Buildable;
  readonly build: Buildable;
}
const possible: ToolCall<Record<string, never>, Possible> = {
  title: 'Say whether the component can be built here',
  arguments: { type: 'object', properties: {} },
  run: async (_, host) => ({ install: await buildable(host, 'install'), build: await buildable(host, 'build') }),
};

export const calls = { check, possible, install, build, stop: node.stop } satisfies ToolCalls;
