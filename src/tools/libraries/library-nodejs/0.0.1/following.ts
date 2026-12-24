/* An installation or a build that is followed while it runs (etalii.adp spec 124, FR-015): what its commands write is
   told to the pages line by line as it comes, and a person can stop it, which ends the command that runs with every
   process it started and starts none after it. */
import { newShortGuid } from '../../../../core/platform/ids';
import type { ToolCallIo, ToolRunIn, ToolServiceHost } from '../../../../core/platform/service/tool-service';

/** What the pages are told as an installation or a build starts, under the topic STARTED, and once it ended, under
    ENDED, whoever started it: a page or the agent. */
export interface WorkStarted {
  readonly run: string;
  readonly item: string;
  readonly doing: 'install' | 'build';
}
export interface WorkEnded<T> extends WorkStarted {
  /* what it came to; none where it was refused */
  readonly built?: T;
}
export const STARTED = 'started';
export const ENDED = 'ended';
export const OUTPUT = 'output';

/** What a page is told of a line that something that runs wrote, under the topic OUTPUT. */
export interface RunOutput {
  readonly run: string;
  readonly line: string;
  readonly err: boolean;
}

/** What runs, by its id, to stop it: a script, an installation or a build. */
export const running = new Map<string, { stop: () => void }>();

/** An installation or a build that runs. */
export interface Following {
  /* whether a person stopped it: nothing more is started for it */
  readonly stopped: () => boolean;
  /* runs a command to its end, telling what it writes as it comes, and answers all it wrote */
  run: (
    io: ToolCallIo,
    command: string,
    words: readonly string[],
    within: ToolRunIn & { readonly timeoutMs: number },
    called: string,
  ) => Promise<{ readonly code: number; readonly out: string; readonly err: string }>;
}

/** Does an installation or a build so that the pages follow it, and ends what it left running when it is over. */
export async function followed<T>(
  host: ToolServiceHost,
  doing: WorkStarted['doing'],
  work: (following: Following) => Promise<T>,
): Promise<T> {
  const about: WorkStarted = { run: newShortGuid(), item: host.item, doing };
  let stopped = false;
  let now: (() => void) | undefined;
  const line = (text: string, err: boolean): void => {
    host.push(OUTPUT, { run: about.run, line: text, err } satisfies RunOutput);
  };
  running.set(about.run, {
    stop: () => {
      stopped = true;
      now?.();
    },
  });
  host.push(STARTED, about);
  const following: Following = {
    stopped: () => stopped,
    async run(io, command, words, { timeoutMs, ...within }, called) {
      line(`> ${called}`, false);
      const wrote = { out: [] as string[], err: [] as string[] };
      let ended!: (code: number) => void;
      const end = new Promise<number>(done => (ended = done));
      const started = await io.start(command, words, within, {
        out: (text, err) => {
          wrote[err ? 'err' : 'out'].push(text);
          line(text, err);
        },
        exit: ended,
      });
      now = started.stop;
      if (stopped) {
        started.stop();
      }
      const late = setTimeout(started.stop, timeoutMs);
      const code = await end;
      clearTimeout(late);
      now = undefined;
      return { code, out: wrote.out.join('\n'), err: wrote.err.join('\n') };
    },
  };
  let built: T | undefined;
  try {
    built = await work(following);
    return built;
  } finally {
    running.delete(about.run);
    host.push(ENDED, { ...about, ...(built === undefined ? {} : { built }) } satisfies WorkEnded<T>);
  }
}
