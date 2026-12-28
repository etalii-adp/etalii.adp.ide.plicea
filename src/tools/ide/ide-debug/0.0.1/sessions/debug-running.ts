/* The agent's functions that start, step and pause a program that is debugged, and read where it is. */
import type { ToolCall } from '../../../../../core/platform/service/tool-call';
import {
  type Breakpoints,
  FILE,
  FRAME,
  LINES,
  MOST_FRAMES,
  SECONDS,
  SESSION,
  THREAD,
  WAIT_S,
  args,
  breakpointsSaid,
  frameSaid,
  framesOf,
  goneOn,
  stateSaid,
  takenIn,
  threadOf,
  variablesSaid,
} from './debug-said';
import type { ToolDeclaring } from '../../../../../core/platform/service/tool-service';
import { type DebugLauncher, asked, endOf, keptSessions, sessionOf, settled, started, stopped } from './debug-kept';

/** What the rest of it takes of this. */
export interface DebugRunningCallsParts {
  readonly debug_start: ToolCall<Record<string, unknown>, string>;
  readonly debug_wait: ToolCall<{ session: string; seconds?: number }, string>;
  readonly debug_continue: ToolCall<{ session: string; thread?: number; seconds?: number }, string>;
  readonly debug_step: ToolCall<
    { session: string; how: 'over' | 'into' | 'out'; thread?: number; seconds?: number },
    string
  >;
  readonly debug_pause: ToolCall<{ session: string; seconds?: number }, string>;
  readonly debug_breakpoints: ToolCall<{ session: string; file: string; lines: number[] }, string>;
  readonly debug_stack: ToolCall<{ session: string; thread?: number }, string>;
  readonly debug_variables: ToolCall<{ session: string; frame?: number; reference?: number }, string>;
}

/** The agent's functions that start, step and pause a program that is debugged, and read where it is. */
export function debugRunningCalls(tool: ToolDeclaring, launcher: DebugLauncher): DebugRunningCallsParts {
  const what = launcher.what;
  const debug_start: ToolCall<Record<string, unknown>, string> = {
    title: `Debug ${what} for the agent`,
    arguments: args(
      {
        ...launcher.arguments,
        breakpoints: {
          type: 'array',
          description: `The breakpoints to stop at, by file: the program stops at the first it reaches. ${launcher.takes.join(', ')} files take them.`,
          items: {
            type: 'object',
            properties: { file: FILE, lines: LINES },
            required: ['file', 'lines'],
          },
          maxItems: 100,
        },
        seconds: SECONDS,
      },
      launcher.required,
    ),
    async run(given, host) {
      const {
        breakpoints = [],
        seconds = WAIT_S,
        ...rest
      } = given as {
        breakpoints?: Breakpoints[];
        seconds?: number;
      };
      const live = keptSessions().find(one => one.item === host.item && one.by === 'agent');
      if (live) {
        throw new Error(`${what} is debugged already, in session ${live.id}: debug_stop ends it first.`);
      }
      for (const one of breakpoints) {
        takenIn(launcher, one.file);
      }
      const failed = await launcher.prepare?.(rest, host);
      if (failed) {
        throw new Error(failed);
      }
      const session = await started(launcher, tool, rest, host, 'agent');
      try {
        const set: string[] = [];
        for (const one of breakpoints) {
          set.push(await breakpointsSaid(session, launcher, one.file, one.lines));
        }
        await asked(session, 'configurationDone', {});
        await settled(session, seconds);
        return [
          `Debugging ${session.program} in session ${session.id}.`,
          ...set,
          await stateSaid(session, seconds),
        ].join('\n');
      } catch (error) {
        await stopped(session);
        endOf(session);
        throw error;
      }
    },
    agent: {
      description: `Starts ${what} under its debugger, with breakpoints, and waits until it stops at one, ends, or the time is up. Answers the session it is debugged in, which the other debug_ functions take, and where it stopped: the file, the line and the call stack.`,
      meta: {
        title: `Debug ${what}`,
        effect: { does: 'adds', repeatable: false },
        when: 'Use it to find out what a program does at a line: why a value is wrong, where it fails, which way it goes.',
        examples: [
          { ...launcher.example, breakpoints: [{ file: `src/Program${launcher.takes[0] ?? ''}`, lines: [12] }] },
        ],
      },
      said: answer => answer,
    },
  };
  const debug_wait: ToolCall<{ session: string; seconds?: number }, string> = {
    title: 'Wait for a program that is debugged to stop',
    arguments: args({ session: SESSION, seconds: SECONDS }, ['session']),
    async run({ session: id, seconds = WAIT_S }, host) {
      const session = sessionOf(id, host.item);
      await settled(session, seconds);
      return stateSaid(session, seconds);
    },
    agent: {
      description: 'Waits until the program stops at a breakpoint or ends, or the time is up, and says where it is.',
      meta: { title: 'Wait for the program to stop', effect: { does: 'reads' } },
      said: answer => answer,
    },
  };
  const debug_continue: ToolCall<{ session: string; thread?: number; seconds?: number }, string> = {
    title: 'Continue a program that stopped',
    arguments: args({ session: SESSION, thread: THREAD, seconds: SECONDS }, ['session']),
    run: ({ session, thread, seconds = WAIT_S }, host) =>
      goneOn(sessionOf(session, host.item), 'continue', thread, seconds),
    agent: {
      description:
        'Lets the program that stopped run on, until it stops at a breakpoint again, ends, or the time is up, and says where it is.',
      meta: { title: 'Continue the program', effect: { does: 'changes', repeatable: false } },
      said: answer => answer,
    },
  };
  const STEPS = { over: 'next', into: 'stepIn', out: 'stepOut' } as const;
  const debug_step: ToolCall<{ session: string; how: keyof typeof STEPS; thread?: number; seconds?: number }, string> =
    {
      title: 'Step a program that stopped',
      arguments: args(
        {
          session: SESSION,
          how: {
            type: 'string',
            description:
              'over runs the line and stops at the next, into goes into the function the line calls, out runs to the end of the function and stops where it was called.',
            enum: ['over', 'into', 'out'],
          },
          thread: THREAD,
          seconds: SECONDS,
        },
        ['session', 'how'],
      ),
      run: ({ session, how, thread, seconds = WAIT_S }, host) =>
        goneOn(sessionOf(session, host.item), STEPS[how], thread, seconds),
      agent: {
        description:
          'Steps the program that stopped by a line, into a call or out of the function, and says where it stopped.',
        meta: {
          title: 'Step the program',
          effect: { does: 'changes', repeatable: false },
          examples: [{ session: 'the session', how: 'over' }],
        },
        said: answer => answer,
      },
    };
  const debug_pause: ToolCall<{ session: string; seconds?: number }, string> = {
    title: 'Pause a program that is debugged',
    arguments: args({ session: SESSION, seconds: SECONDS }, ['session']),
    async run({ session: id, seconds = WAIT_S }, host) {
      const session = sessionOf(id, host.item);
      if (session.state === 'running') {
        await asked(session, 'pause', { thread: 0 });
        await settled(session, seconds);
      }
      return stateSaid(session, seconds);
    },
    agent: {
      description: 'Pauses the program where it runs, as at a breakpoint, and says where it stopped.',
      meta: { title: 'Pause the program', effect: { does: 'changes' } },
      said: answer => answer,
    },
  };
  const debug_breakpoints: ToolCall<{ session: string; file: string; lines: number[] }, string> = {
    title: 'Set the breakpoints of a file of a program that is debugged',
    arguments: args(
      {
        session: SESSION,
        file: FILE,
        lines: { ...LINES, description: 'The lines to stop at, from 1; none takes every breakpoint of the file away.' },
      },
      ['session', 'file', 'lines'],
    ),
    run: ({ session, file, lines }, host) => breakpointsSaid(sessionOf(session, host.item), launcher, file, lines),
    agent: {
      description: 'Sets the breakpoints of a file of the program that is debugged, in place of those it had.',
      meta: {
        title: 'Set breakpoints',
        effect: { does: 'changes' },
        examples: [{ session: 'the session', file: `src/Program${launcher.takes[0] ?? ''}`, lines: [12, 30] }],
      },
      said: answer => answer,
    },
  };
  const debug_stack: ToolCall<{ session: string; thread?: number }, string> = {
    title: 'Read the call stack of a program that stopped',
    arguments: args({ session: SESSION, thread: THREAD }, ['session']),
    async run({ session: id, thread }, host) {
      const session = sessionOf(id, host.item);
      if (session.state !== 'stopped') {
        throw new Error('The program has not stopped: it has a call stack to read once it stops.');
      }
      const threads =
        ((await asked(session, 'threads', {})) as { threads?: Array<{ id: number; name: string }> }).threads ?? [];
      const frames = await framesOf(session, threadOf(session, thread));
      return [
        `Threads: ${threads.map(one => `${one.id} (${one.name})`).join(', ') || 'none'}.`,
        `The call stack of thread ${threadOf(session, thread)}:`,
        ...frames.slice(0, MOST_FRAMES).map(one => `- ${frameSaid(one)}`),
        frames.length > MOST_FRAMES ? `... and ${frames.length - MOST_FRAMES} frames more.` : '',
      ]
        .filter(Boolean)
        .join('\n');
    },
    agent: {
      description: 'Lists the threads of the program that stopped, and the call stack of one, each frame with its id.',
      meta: { title: 'Read the call stack', effect: { does: 'reads' } },
      said: answer => answer,
    },
  };
  const debug_variables: ToolCall<{ session: string; frame?: number; reference?: number }, string> = {
    title: 'Read the variables of a program that stopped',
    arguments: args(
      {
        session: SESSION,
        frame: FRAME,
        reference: {
          type: 'integer',
          description:
            'The members of a value to read, by the reference an earlier answer gave it; the variables of the frame where none is given.',
          minimum: 1,
        },
      },
      ['session'],
    ),
    async run({ session: id, frame, reference }, host) {
      const session = sessionOf(id, host.item);
      if (session.state !== 'stopped') {
        throw new Error('The program has not stopped: it has variables to read once it stops.');
      }
      if (reference !== undefined) {
        return [`The members of reference ${reference}:`, ...(await variablesSaid(session, reference))].join('\n');
      }
      const at = frame ?? (await framesOf(session, threadOf(session)))[0]?.id ?? 0;
      const scopes =
        (
          (await asked(session, 'scopes', { frame: at })) as {
            scopes?: Array<{ name: string; variablesReference: number; expensive?: boolean }>;
          }
        ).scopes ?? [];
      const said: string[] = [];
      for (const scope of scopes) {
        said.push(
          scope.expensive
            ? `${scope.name}: many; debug_variables with reference ${scope.variablesReference} lists them.`
            : `${scope.name}:`,
        );
        if (!scope.expensive) {
          said.push(...(await variablesSaid(session, scope.variablesReference)));
        }
      }
      return [`The variables of frame ${at}:`, ...said].join('\n');
    },
    agent: {
      description:
        'Reads the variables of a frame of the program that stopped, by scope, each with its type and value, and a reference where it has members, which reads them in turn.',
      meta: { title: 'Read the variables', effect: { does: 'reads' } },
      said: answer => answer,
    },
  };
  return {
    debug_start,
    debug_wait,
    debug_continue,
    debug_step,
    debug_pause,
    debug_breakpoints,
    debug_stack,
    debug_variables,
  };
}
