/* What the page and the agent have done with the code of a tool: it is checked, tested, tried out, built, and put in the
   Plicea that runs and taken out again. */
import type { ToolCall } from '../../../../../../core/platform/service/tool-call';
import type { ToolBuilt, ToolServiceHost } from '../../../../../../core/platform/service/tool-service';
import {
  type BuiltSaid,
  builtSaid,
  type Findings,
  findingsSaid,
  loadedSaid,
  missingOf,
  type Standing,
  standingSaid,
  testedSaid,
  triedSaid,
} from '../../format/answers';
import { findingsOf } from '../../format/findings';
import type { Built, Checked, CodeFinding, Tested, Tried } from '../../format/work';
import { tellCame, tellChanged, tellFindings, tellTests } from './telling';
import { ask, codeOf, filesIn, follow, joined, mayRun, pathIn, type Work, workOf } from './code';

const NOTHING = { type: 'object', properties: {} } as const;
const loadedIn = async (host: ToolServiceHost, { doc }: Work): Promise<ToolBuilt | undefined> =>
  (await host.tools?.loaded())?.find(one => one.tool === doc.tool);

export const state: ToolCall<Record<string, never>, Standing> = {
  title: 'Say how the tool stands',
  arguments: NOTHING,
  looked: true,
  run: async (_args, host) => {
    const work = await workOf(host);
    const { texts, others } = await filesIn(host, work.folder);
    const files = Object.keys(texts);
    const loaded = await loadedIn(host, work);
    const trusted = await host.trust?.answered();
    return {
      folder: work.folder,
      files,
      others,
      missing: missingOf(work.doc, files),
      findings: findingsOf(work.doc).map(one => one.message),
      ...(loaded ? { loaded } : {}),
      runs: host.offered.ownComputer && !!host.trust,
      ...(trusted === undefined ? {} : { trusted }),
    };
  },
  agent: {
    description:
      'Says how the tool of an .adpt file stands: where its code goes, which files there are, what a whole tool still lacks (tests, examples, documentation, functions of the agent), what is wrong with the .adpt file, and whether it is loaded. Start here.',
    meta: { title: 'Say how the tool stands', effect: { does: 'reads' } },
    said: standingSaid,
  },
};

export const trust: ToolCall<{ trusted: boolean }, null> = {
  title: 'Say whether the project may run its own code',
  arguments: {
    type: 'object',
    properties: { trusted: { type: 'boolean', description: 'Whether it may.' } },
    required: ['trusted'],
  },
  run: async ({ trusted }, host) => {
    if (!host.trust?.answer) {
      throw new Error('Only a person says that a project may run its own code, on their own computer.');
    }
    await host.trust.answer(trusted);
    return null;
  },
};

const sorted = (said: readonly CodeFinding[], checked: Checked): Findings => ({
  findings: [...said, ...checked.findings],
});
export const check: ToolCall<Record<string, never>, Findings> = {
  title: 'Check the code of the tool',
  arguments: NOTHING,
  run: async (_args, host) => {
    const work = await workOf(host);
    await follow(host, work);
    const { code, said } = await codeOf(host, work);
    const is = sorted(said, await ask<Checked>(host, { do: 'check', ...code }));
    tellFindings(host, work, is.findings);
    tellCame(host, { did: 'check', is });
    return is;
  },
  agent: {
    description:
      "Checks the whole code of the tool with the TypeScript compiler against this Plicea's own sources, and what it imports against what Plicea lends a tool: every finding has its file, line and column. Do this after each round of changes, before the tests.",
    meta: { title: 'Check the code of the tool', effect: { does: 'reads' } },
    said: findingsSaid,
  },
};

export const run_tests: ToolCall<{ only?: string }, Tested> = {
  title: 'Run the tests of the tool',
  arguments: {
    type: 'object',
    properties: {
      only: { type: 'string', description: 'Part of the name of a test file or an example, to run those alone.' },
    },
  },
  run: async ({ only }, host) => {
    await mayRun(host);
    const work = await workOf(host);
    await follow(host, work);
    const { code } = await codeOf(host, work);
    const is = await ask<Tested>(host, { do: 'test', ...code, ...(only ? { only } : {}) });
    tellTests(host, work, is, !only);
    tellCame(host, { did: 'run_tests', is });
    return is;
  },
  agent: {
    description:
      "Runs the tests of the tool (tests/*.test.ts, written with node:test and node:assert/strict), and reads every file under examples/ as the tool does and has the tool's checks look at it. A test that fails says why and where in the code. Needs a computer and the person's trust in the project.",
    meta: { title: 'Run the tests of the tool', effect: { does: 'reads' }, examples: [{}] },
    said: testedSaid,
  },
};

interface Given {
  readonly name: string;
  readonly text?: string;
  readonly number?: number;
  readonly flag?: boolean;
  readonly texts?: readonly string[];
}
const valueOf = ({ text, number, flag, texts }: Given): unknown => text ?? number ?? flag ?? texts;

export const try_out: ToolCall<{ file?: string; call?: string; given?: readonly Given[] }, Tried> = {
  title: 'Try the tool out',
  arguments: {
    type: 'object',
    properties: {
      file: {
        type: 'string',
        description:
          'A file of the tool to try it with, by its path in the folder of the code, as examples/first.yaml. What a new item starts with where it is left out.',
      },
      call: {
        type: 'string',
        description: 'A function of the tool for the agent to call on it, by its name, as add_entry.',
      },
      given: {
        type: 'array',
        description:
          'The arguments of that function, each by its name with one value: a text, a number, a flag or a list of texts.',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'The name of the argument.' },
            text: { type: 'string', description: 'Its value, where that is a text.' },
            number: { type: 'number', description: 'Its value, where that is a number.' },
            flag: { type: 'boolean', description: 'Its value, where that is true or false.' },
            texts: {
              type: 'array',
              items: { type: 'string' },
              description: 'Its value, where that is a list of texts.',
            },
          },
          required: ['name'],
        },
      },
    },
  },
  run: async ({ file, call, given = [] }, host) => {
    await mayRun(host);
    const work = await workOf(host);
    await follow(host, work);
    const { code } = await codeOf(host, work);
    const path = file && pathIn(file);
    const text = path ? code.files[path] : undefined;
    if (path && text === undefined) {
      throw new Error(`There is no file ${path} in ${work.folder}.`);
    }
    const is = await ask<Tried>(host, {
      do: 'try',
      ...code,
      ...(text === undefined ? {} : { text }),
      ...(call ? { call, args: Object.fromEntries(given.map(one => [one.name, valueOf(one)])) } : {}),
    });
    tellCame(host, { did: 'try_out', is });
    return is;
  },
  agent: {
    description:
      "Tries the tool out without its page, step by step: what a new item starts with, whether its file reads back as it was written, what its checks find, what the agent reads of it, and one of its functions of the agent with the arguments you give. Nothing of the project changes. Needs a computer and the person's trust in the project.",
    meta: {
      title: 'Try the tool out',
      effect: { does: 'reads' },
      examples: [{}, { file: 'examples/first.yaml', call: 'add_entry', given: [{ name: 'name', text: 'Third' }] }],
    },
    said: triedSaid,
  },
};

async function built(host: ToolServiceHost, work: Work): Promise<Built> {
  await follow(host, work);
  const { code, said } = await codeOf(host, work);
  const made = await ask<Built>(host, { do: 'build', ...code });
  const { findings } = sorted(said, made);
  tellFindings(host, work, findings);
  return said.some(one => one.severity === 'error') ? { findings } : { ...made, findings };
}
const sizes = ({ findings, package: files }: Built): BuiltSaid => ({
  findings,
  ...(files ? { files: Object.fromEntries(Object.entries(files).map(([name, text]) => [name, text.length])) } : {}),
});
const told = (host: ToolServiceHost, did: 'build' | 'load', is: BuiltSaid): BuiltSaid => {
  tellCame(host, { did, is });
  return is;
};

export const build: ToolCall<{ keep?: boolean }, BuiltSaid> = {
  title: 'Build the tool',
  arguments: {
    type: 'object',
    properties: {
      keep: {
        type: 'boolean',
        description:
          'true to write the package into the project too, in dist/ beside the .adpt file, to give it to others.',
      },
    },
  },
  run: async ({ keep }, host) => {
    const work = await workOf(host);
    const made = await built(host, work);
    if (!keep || !made.package) {
      return told(host, 'build', sizes(made));
    }
    if (!host.write) {
      throw new Error('Nothing of this project can be written.');
    }
    /* a folder of the version, so that a version that was given to others stays as it was */
    const kept = joined(work.base, 'dist', `${work.doc.tool}@${work.doc.version}`);
    await host.write(
      'Keep Package',
      Object.fromEntries(Object.entries(made.package).map(([name, text]) => [joined(kept, name), text])),
    );
    return told(host, 'build', { ...sizes(made), kept });
  },
  agent: {
    description:
      'Checks the code of the tool and makes the package Plicea loads of it, without loading it: says what the package holds, or what keeps it from being made.',
    meta: { title: 'Build the tool', effect: { does: 'changes' }, examples: [{}, { keep: true }] },
    said: builtSaid,
  },
};

export const load: ToolCall<Record<string, never>, BuiltSaid> = {
  title: 'Build the tool and load it',
  arguments: NOTHING,
  run: async (_args, host) => {
    await mayRun(host);
    if (!host.tools) {
      throw new Error('This Plicea loads no tools that are built in a project.');
    }
    const work = await workOf(host);
    const made = await built(host, work);
    if (!made.package) {
      return told(host, 'load', sizes(made));
    }
    const loaded = await host.tools.load(made.package);
    tellChanged(host);
    return told(host, 'load', { ...sizes(made), loaded });
  },
  agent: {
    description:
      "Builds the tool and puts it in the Plicea that runs, without a restart. What was loaded of it before is unloaded first, so this is also how a change of its code is tried: open pages show the new version. Then add an item of it with the functions of the hierarchy, or open an example, and use its functions of the agent, which are offered from your next turn on. Needs a computer and the person's trust in the project.",
    meta: { title: 'Build the tool and load it', effect: { does: 'changes' } },
    said: builtSaid,
  },
};

export const unload: ToolCall<Record<string, never>, { loaded?: ToolBuilt; was: boolean }> = {
  title: 'Unload the tool',
  arguments: NOTHING,
  run: async (_args, host) => {
    const work = await workOf(host);
    const was = (await host.tools?.unload(work.doc.tool)) ?? false;
    tellChanged(host);
    const loaded = await loadedIn(host, work);
    return { was, ...(loaded ? { loaded } : {}) };
  },
  agent: {
    description:
      'Takes the tool out of the Plicea that runs. Its code and the items made with it stay; the version Plicea comes with, where there is one, runs again.',
    meta: { title: 'Unload the tool', effect: { does: 'changes' } },
    said: ({ was, loaded }) => (was ? `It was taken out. ${loadedSaid(loaded)}` : 'It was not loaded.'),
  },
};
