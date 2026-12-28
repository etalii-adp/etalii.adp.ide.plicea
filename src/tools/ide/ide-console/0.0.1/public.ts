/* What a tool's service writes to the Console tool window with, whatever it runs: a build, a run of tests, an
   installation, an analysis or a program. What its commands write is told to the pages as it comes, under one topic for
   every tool, and kept here in the program's memory, so that a page that opens later still finds it and the agent a
   person set can read it. One output is kept for each thing that is done to an item (its key): doing it again takes the
   place of what it wrote before, as a run configuration of a JetBrains IDE keeps its tab.

   How a command is started stays the tool's: `io` hands it the same commands as ide-io's, which write to the console
   too. */
import { newShortGuid } from '../../../../core/platform/ids';
import type { ToolCall, ToolCalls } from '../../../../core/platform/service/tool-call';
import type { ToolCallIo, ToolRunIn, ToolServiceHost } from '../../../../core/platform/service/tool-service';

/** A line that was written, to the output or to the errors. */
export interface ConsoleLine {
  readonly text: string;
  readonly err: boolean;
}
/** How far what writes an output is: it ends by itself, with the exit code it had, is stopped by a person, or is
    refused before it ran. */
export type ConsoleState = 'running' | 'ended' | 'stopped' | 'refused';
/** Where a command ran: the folder, and the root folder it is in, whose address in the project is `at`. */
export interface ConsolePlace {
  readonly root: string;
  readonly at: string;
  readonly folder: string;
}
/** What an output is of: the id of this run of it, the item it is done to, what is done to it (key) and what that is
    called, as Build or the name of a script. */
export interface ConsoleAbout {
  readonly id: string;
  readonly item: string;
  readonly key: string;
  readonly label: string;
  readonly state: ConsoleState;
  readonly code?: number;
  /* where the last command ran on the computer the program runs on, and the root folder with its address in the project:
     a file below it that was written opens (client/lines.ts) */
  readonly place?: ConsolePlace;
}
/** What the pages are told under the topic CONSOLE: the output as it is now, and lines it has more, of which the first
    is the output's line number `at`, from 0. */
export interface ConsoleTold {
  readonly about: ConsoleAbout;
  readonly at: number;
  readonly lines: readonly ConsoleLine[];
}
export const CONSOLE = 'console';
/** The lines of an output that are kept: its last ones, as a console keeps them. */
export const KEPT_LINES = 4000;
/* how long lines are gathered before the pages are told, and how many outputs are kept of everything that ran */
const GATHERED_MS = 80;
const KEPT_OUTPUTS = 60;

interface Held {
  readonly project: string;
  about: ConsoleAbout;
  lines: ConsoleLine[];
  /* the lines written in all, and how many of them the pages were told */
  written: number;
  told: number;
  timer?: ReturnType<typeof setTimeout> | undefined;
  stop?: (() => void) | undefined;
  readonly push: ToolServiceHost['push'];
}
const held = new Map<string, Held>();
const nameOf = (project: string, item: string, key: string): string => `${project}/${item}/${key}`;

/* tells the pages what was written since they were told last */
function tell(one: Held): void {
  clearTimeout(one.timer);
  one.timer = undefined;
  const at = Math.max(one.told, one.written - one.lines.length);
  const lines = one.lines.slice(one.lines.length - (one.written - at));
  one.told = one.written;
  one.push(CONSOLE, { about: one.about, at, lines } satisfies ConsoleTold);
}
/* forgets the outputs that ended first, where there are more than are kept */
function trim(): void {
  for (const [name, one] of held) {
    if (held.size <= KEPT_OUTPUTS) {
      return;
    }
    if (one.about.state !== 'running') {
      held.delete(name);
    }
  }
}

/** How a command is run so that the console shows it: what is shown of a line it writes (the line where nothing is said,
    none where the answer is undefined, as what a test runner writes for a program to read; a text of more lines is shown
    as those, and what a program writes as errors that is none, as how far it is, is shown as such), what it is
    called where that is not its name with its arguments, and a secret that is never shown. */
export interface ConsoleShown {
  readonly shown?: (line: string, err: boolean) => string | ConsoleLine | undefined;
  readonly called?: string;
  readonly hides?: string;
}
/** An output that is written. */
export interface ConsoleOutput {
  readonly id: string;
  /** whether a person stopped it: nothing more is to be started for it */
  stopped: () => boolean;
  /** writes what the tool itself has to say; a text of more lines is written as those */
  write: (text: string, err?: boolean) => void;
  /** ide-io, whose commands (run and start) write to the output as well, and are stopped with it */
  io: (io: ToolCallIo, how?: ConsoleShown) => ToolCallIo;
}

const quoted = (word: string): string => (/\s/.test(word) ? `"${word}"` : word);
/** A command as it is written before what it writes, as a person would type it. */
const commandLine = (command: string, args: readonly string[]): string =>
  [command.split(/[\\/]/).pop() ?? command, ...args].map(quoted).join(' ');

/* begins an output, in the place of what the same thing wrote before; where that runs still, as the build of a person
   while the agent builds too, beside it under a number */
function begun(host: ToolServiceHost, wanted: string, called: string) {
  let key = wanted;
  let label = called;
  for (let n = 2; held.get(nameOf(host.project, host.item, key))?.about.state === 'running'; n++) {
    key = `${wanted} (${n})`;
    label = `${called} (${n})`;
  }
  const stops = new Set<() => void>();
  let stopped = false;
  let code: number | undefined;
  const one: Held = {
    project: host.project,
    about: { id: newShortGuid(), item: host.item, key, label, state: 'running' },
    lines: [],
    written: 0,
    told: 0,
    stop: () => {
      stopped = true;
      for (const stop of stops) {
        stop();
      }
    },
    push: (topic, body) => {
      host.push(topic, body);
    },
  };
  const name = nameOf(host.project, host.item, key);
  held.delete(name);
  held.set(name, one);
  trim();
  const write = (text: string, err = false): void => {
    for (const line of text.replace(/\r?\n$/, '').split(/\r?\n/)) {
      one.lines.push({ text: line, err });
      one.written++;
    }
    if (one.lines.length > KEPT_LINES * 1.25) {
      one.lines = one.lines.slice(-KEPT_LINES);
    }
    one.timer ??= setTimeout(() => {
      tell(one);
    }, GATHERED_MS);
  };
  const end = (state: ConsoleState, exit = code): void => {
    if (one.about.state !== 'running') {
      return;
    }
    const over = stopped ? 'stopped' : state;
    one.about = { ...one.about, state: over, ...(exit !== undefined && over === 'ended' ? { code: exit } : {}) };
    one.stop = undefined;
    tell(one);
  };
  /* a command that writes to the output while it runs */
  const start =
    (io: ToolCallIo, { shown = line => line, called, hides }: ConsoleShown): ToolCallIo['start'] =>
    async (command, args, within, told) => {
      const hidden = (text: string): string => (hides ? text.replaceAll(hides, '***') : text);
      const { where } = host;
      if (where) {
        const place = { root: within.root, at: where.at ?? '', folder: within.cwd ?? within.root };
        one.about = { ...one.about, place };
      }
      write(hidden(`> ${called ?? commandLine(command, args)}`));
      const started = await io.start(command, args, within, {
        ...told,
        out: (line, err) => {
          const seen = shown(line, err);
          if (seen !== undefined) {
            const one = typeof seen === 'string' ? { text: seen, err } : seen;
            write(hidden(one.text), one.err);
          }
          told.out(line, err);
        },
        exit: exit => {
          stops.delete(started.stop);
          code = exit;
          told.exit(exit);
        },
      });
      stops.add(started.stop);
      if (stopped) {
        started.stop();
      }
      return started;
    };
  /* runs a command to its end, as ide-io does, and answers all it wrote; one that reads what it is handed is run by
     ide-io itself, and what it wrote is written once it ended */
  const run =
    (io: ToolCallIo, how: ConsoleShown): ToolCallIo['run'] =>
    async (command, args, within) => {
      if (within.input !== undefined) {
        write(`> ${how.called ?? commandLine(command, args)}`);
        const ran = await io.run(command, args, within);
        code = ran.code;
        write([ran.out, ran.err].filter(Boolean).join('\n'), ran.code !== 0);
        return ran;
      }
      const { timeoutMs, input: _none, ...where } = within;
      const wrote = { out: [] as string[], err: [] as string[] };
      let ended!: (code: number) => void;
      const over = new Promise<number>(done => (ended = done));
      const started = await start(io, how)(command, args, where satisfies ToolRunIn, {
        out: (line, err) => {
          wrote[err ? 'err' : 'out'].push(line);
        },
        exit: ended,
      });
      const late = timeoutMs
        ? setTimeout(() => {
            write(`Stopped: it did not end in ${Math.round(timeoutMs / 60_000)} minutes.`, true);
            started.stop();
          }, timeoutMs)
        : undefined;
      const exit = await over;
      clearTimeout(late);
      return { code: exit, out: wrote.out.join('\n'), err: wrote.err.join('\n') };
    };
  const output: ConsoleOutput = {
    id: one.about.id,
    stopped: () => stopped,
    write,
    io: (io, how = {}) => ({ ...io, start: start(io, how), run: run(io, how) }),
  };
  tell(one);
  return { output, end };
}

const sentenceOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Does something whose output the console shows from its start to its end: what `work` runs through the output's io,
    and what it writes itself. What it is refused with is written too, and refused on. */
export async function consoled<T>(
  host: ToolServiceHost,
  { key, label }: { readonly key: string; readonly label: string },
  work: (output: ConsoleOutput) => Promise<T>,
): Promise<T> {
  const { output, end } = begun(host, key, label);
  try {
    const done = await work(output);
    end('ended');
    return done;
  } catch (error) {
    output.write(sentenceOf(error), true);
    end('refused');
    throw error;
  }
}

/** Starts a program that runs on, whose output the console shows until it ends: `work` starts it through the output's io
    and hands `ended` its exit code. Answers what `work` does, once it started. */
export async function consoledOn<T>(
  host: ToolServiceHost,
  { key, label }: { readonly key: string; readonly label: string },
  work: (output: ConsoleOutput, ended: (code: number) => void) => Promise<T>,
): Promise<T> {
  const { output, end } = begun(host, key, label);
  try {
    return await work(output, code => {
      end('ended', code);
    });
  } catch (error) {
    output.write(sentenceOf(error), true);
    end('refused');
    throw error;
  }
}

/** Stops what writes the output of an id, with every command it started; false where it runs no more. */
export function stopConsoled(host: ToolServiceHost, id: string): boolean {
  const one = [...held.values()].find(other => other.about.id === id && other.project === host.project);
  one?.stop?.();
  return !!one && one.about.state === 'running';
}

/* the outputs of an item, the one that began last at the end */
const outputsOf = (host: ToolServiceHost): Held[] =>
  [...held.values()].filter(one => one.project === host.project && one.about.item === host.item);

const HOW = { running: 'is still running', stopped: 'was stopped', refused: 'could not run', ended: 'ended' };
/* how many lines of an output the agent is told where it says nothing, and at most */
const LINES = 100;
const MOST_LINES = 1000;

/** What the agent is told of the outputs of an item. */
export function outputSaid(
  outputs: readonly ConsoleTold[],
  given: { readonly output?: string; readonly lines?: number },
): string {
  const names = outputs.map(one => one.about.key).join(', ');
  const asked = given.output === undefined ? outputs.at(-1) : outputs.find(one => one.about.key === given.output);
  if (!asked) {
    return outputs.length
      ? `The console holds no output called ${given.output} of it, but it holds: ${names}.`
      : 'The console holds no output of it: nothing was built, tested or run since Plicea started.';
  }
  const { about } = asked;
  const lines = asked.lines.slice(-(given.lines ?? LINES)).map(one => one.text);
  return [
    `${about.label} ${HOW[about.state]}${about.code === undefined ? '' : ` with exit code ${about.code}`}. The console holds: ${names}.`,
    lines.length ? `Its last ${lines.length} lines:\n${lines.join('\n')}` : 'It wrote nothing.',
  ].join('\n');
}

/** The calls every tool that writes to the console adds to its own: stopping what writes an output, the outputs of an
    item as a page that opens later asks for them, and, for the agent, reading one. `what` is what the item is called to
    the agent, as "the project", and `family` the name its functions begin with where the tool has no agent form. */
export function consoleCalls(what: string, family?: string): ToolCalls {
  const consoleStop: ToolCall<{ id: string }, { stopped: boolean }> = {
    title: 'Stop what writes to the console',
    arguments: {
      type: 'object',
      properties: { id: { type: 'string', description: 'The id of the output.', minLength: 1, maxLength: 80 } },
      required: ['id'],
    },
    run: ({ id }, host) => ({ stopped: stopConsoled(host, id) }),
  };
  const consoleOutputs: ToolCall<Record<string, never>, readonly ConsoleTold[]> = {
    title: 'Read what the console shows',
    arguments: { type: 'object', properties: {}, required: [] },
    run: (_, host) =>
      outputsOf(host).map(one => ({ about: one.about, at: one.written - one.lines.length, lines: [...one.lines] })),
  };
  const output: ToolCall<{ output?: string; lines?: number }, readonly ConsoleTold[]> = {
    title: `Read what building, testing or running ${what} wrote`,
    arguments: {
      type: 'object',
      properties: {
        output: {
          type: 'string',
          description:
            'Which output, by its name, as build, test or run; the one that began last where none is given. The answer names those there are.',
          minLength: 1,
          maxLength: 400,
        },
        lines: {
          type: 'integer',
          description: `How many of its last lines; ${LINES} where none is given.`,
          minimum: 1,
          maximum: MOST_LINES,
        },
      },
      required: [],
    },
    run: consoleOutputs.run as ToolCall<{ output?: string; lines?: number }, readonly ConsoleTold[]>['run'],
    agent: {
      description: `Reads the last lines of what building, testing or running ${what} wrote, as the Console tool window shows it to the person, whoever started it, while it runs too.`,
      meta: {
        title: `Read the console of ${what}`,
        effect: { does: 'reads' },
        when: 'Use it to see what a build, a run of tests or a program the person started says, or the whole of what you started.',
        examples: [{ output: 'build', lines: 200 }],
      },
      ...(family ? { family } : {}),
      said: (outputs, given) => outputSaid(outputs, given),
    },
  };
  return { consoleStop, consoleOutputs, output };
}
