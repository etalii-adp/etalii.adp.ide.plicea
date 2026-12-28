/* What the tests of ide-language share: the language made up for them, served by the program tests/server.mjs, and a
   host as a call of a language tool's service is handed one, on a folder of the test. */
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FoundInFile, ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import { callsOf } from '../../../ide-io/0.0.1/service/calls-of';
import { files } from '../../../ide-io/0.0.1/service/public';
import { loopbackOf, networkOf, processesOf } from '../../../ide-io/0.0.1/service/processes-of';
import type { LanguageSaid, LanguageTold } from '../public';

const SERVER = join(process.cwd(), 'src/tools/ide/ide-language/0.0.1/tests/server.mjs');

/** The language of the tests, with what its program is started with beside the server itself. */
export const saidOf = (
  name: string,
  flags: readonly string[] = [],
  more: Partial<NonNullable<LanguageSaid['program']>> = {},
): LanguageSaid => ({
  name,
  endings: ['.tl'],
  id: () => 'testlanguage',
  program: {
    tool: { named: { label: name }, io: { commands: ['node'] } },
    find: () => Promise.resolve({ command: process.execPath, path: [] }),
    arguments: [SERVER, ...flags],
    ...more,
  },
});

/** What a host of the test was told. */
export interface Heard {
  readonly pushed: LanguageTold[];
  /* what is found now, by source and file */
  readonly found: Map<string, Map<string, readonly FoundInFile[]>>;
  /* the settings of the tool, which a test changes */
  readonly settings: Record<string, string | boolean | undefined>;
  changed?: ((paths: readonly string[]) => void) | undefined;
  closed?: (() => void) | undefined;
}
export const heard = (): Heard => ({ pushed: [], found: new Map(), settings: {} });

export const hostOf = (root: string, to: Heard, project = 'project'): ToolServiceHost => ({
  item: 'item',
  project,
  account: 'account',
  secret: () => Promise.resolve(undefined),
  setting: key => Promise.resolve(to.settings[key]),
  settingOf: () => Promise.resolve(undefined),
  kept: () => Promise.resolve(null),
  keep: () => Promise.resolve(undefined),
  forget: () => Promise.resolve(undefined),
  push: (_topic, body) => void to.pushed.push(body as LanguageTold),
  found: (source, of) => {
    const by = to.found.get(source) ?? new Map<string, readonly FoundInFile[]>();
    to.found.set(source, by);
    for (const [file, all] of Object.entries(of)) {
      if (all.length) {
        by.set(file, all);
      } else {
        by.delete(file);
      }
    }
  },
  forgets: source => {
    if (source === undefined) {
      to.found.clear();
    } else {
      to.found.delete(source);
    }
  },
  follows: (changed, closed) => {
    to.changed = changed;
    to.closed = closed;
    return () => {
      to.changed = undefined;
    };
  },
  offered: { ownComputer: true, online: false, processes: true, network: true },
  where: { root, file: join(root, 'a.tl') },
  io: one => ({
    home: tmpdir(),
    files,
    run: processesOf(one).run,
    start: processesOf(one).start,
    locate: processesOf(one).locate,
    ask: networkOf(one).ask,
    ...callsOf(one),
    connect: loopbackOf(one).connect,
  }),
});

/** Waits until something holds, looking every few milliseconds; fails where it does not within a while. */
export async function until(holds: () => boolean, what: string, ms = 10_000): Promise<void> {
  const end = Date.now() + ms;
  while (!holds()) {
    if (Date.now() > end) {
      throw new Error(`Waited ${ms} ms for ${what}.`);
    }
    await new Promise(done => setTimeout(done, 10));
  }
}
