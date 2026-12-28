/* The programs the tools debug, as the service keeps them (Peter, 2026-12-21: "all specifics should come from the tool",
   and the agent debugs as a person does): a tool hands a launcher that starts its debugger for the program of an item
   (DebugLauncher), and gets the calls its page debugs with (debug, debugAsk, debugStop) and those the agent a person set
   debugs with (debug_start to debug_stop), all of them generic. A session is kept here, whoever started it, with where
   its program stopped and what it wrote, so that the agent is answered in words: where it stopped, the line, the call
   stack and the variables there. What the debugger tells is told to the pages under the topic DEBUG.

   A debugger is spoken to in the Debug Adapter Protocol, as every debugger is here: netcoredbg speaks it itself, and the
   inspector of Node.js is spoken to in it by its tool (library-nodejs). Files are named by their address from the
   project's root, with forward slashes; the paths of the computer stay here and in the tool. */
import { newShortGuid } from '../../../../core/platform/ids';
import type { AgentParameters, AgentSchema } from '../../../../core/platform/service/agent';
import type { ToolCall, ToolCalls } from '../../../../core/platform/service/tool-call';
import type { ToolCallIo, ToolDeclaring, ToolServiceHost } from '../../../../core/platform/service/tool-service';
import { DEBUG, DEBUG_ASKS, type DebugAsk, type DebugStarted, type DebugTold } from './told';
import { asText } from '../../../../core/platform/texts/as-text';
import { ignored } from '../../../../core/log';

/** A debugger a tool started for a program: the requests of the protocol it answers, and how it is ended with it. */
export interface Debugger {
  ask: <T = unknown>(command: string, args?: object) => Promise<T>;
  stop: () => void;
}
/** What a tool's debugger tells the session it runs in: the events of the protocol, with the paths of this computer in
    their sources, and its end, once the program it debugged ended too. */
export interface DebugTelling {
  told: (event: string, body: unknown) => void;
  ended: () => void;
}
/** How a tool debugs the program of an item; every specific of it is the tool's. */
export interface DebugLauncher {
  /** the program, as the agent is told of it: "the program of the .NET project" */
  readonly what: string;
  /** what debugging takes beside the item, as the script of a package that runs the program; none for a project */
  readonly arguments?: Readonly<Record<string, AgentSchema & { readonly description: string }>>;
  /** which of those have to be given, and a value of each for an example the agent is shown */
  readonly required?: readonly string[];
  readonly example?: Readonly<Record<string, unknown>>;
  /** the endings of the files breakpoints are set in, as '.cs' */
  readonly takes: readonly string[];
  /** what is done before the agent's session starts, as the build of a project in Debug: nothing where it went well,
      else what went wrong, in words. A page does it itself before it asks to debug. */
  prepare?: (args: Readonly<Record<string, unknown>>, host: ToolServiceHost) => Promise<string | undefined>;
  /** starts the debugger for the program and answers once it is ready to be told the breakpoints; what the program
      writes is told as the protocol's output */
  start: (
    args: Readonly<Record<string, unknown>>,
    host: ToolServiceHost,
    telling: DebugTelling,
  ) => Promise<{ readonly debugger: Debugger; readonly program: string }>;
}

/* a program that is debugged, as its session keeps it */
interface Session {
  readonly id: string;
  readonly item: string;
  /* the folder its program is in, and where that is from the project's root: empty for the project's own */
  readonly root: string;
  readonly at: string;
  readonly by: 'page' | 'agent';
  readonly debugger: Debugger;
  readonly program: string;
  readonly io: ToolCallIo;
  readonly push: (topic: string, body: unknown) => void;
  state: 'running' | 'stopped' | 'ended';
  stopped?: { readonly thread: number; readonly reason: string; readonly text?: string } | undefined;
  code?: number | undefined;
  /* what the program wrote since the agent was last told */
  heard: string;
  readonly waiting: Set<() => void>;
}
const sessions = new Map<string, Session>();
/* what the agent is told of a session that ended, for a while after */
const ended = new Map<string, string>();
const MOST_ENDED = 20;
/* the most of what a program wrote that is kept for the agent: the end of it */
const MOST_HEARD = 6000;
/* how long the agent waits for a program to stop by default, and at most */
const WAIT_S = 30;
const MOST_WAIT_S = 600;
/* how long a debugger is given to end once asked */
const END_MS = 3_000;
/* the frames of the call stack, the variables of a scope and the characters of a value the agent is told */
const MOST_FRAMES = 30;
const MOST_VARIABLES = 60;
const MOST_VALUE = 300;

/* the folder of a path, and the separator it uses */
const separatorOf = (path: string): string => (path.includes('\\') && !path.includes('/') ? '\\' : '/');
/** A path of this computer as an address from the root, where it is under the root; undefined where it is not. */
export const addressIn = (root: string, path: string): string | undefined => {
  const slashed = (one: string) => one.replaceAll('\\', '/');
  const base = slashed(root).replace(/\/$/, '') + '/';
  const whole = slashed(path);
  return whole.toLowerCase().startsWith(base.toLowerCase()) ? whole.slice(base.length) : undefined;
};
/** An address from the root as a path of this computer; one that steps out of the root is refused. */
export const pathIn = (root: string, address: string): string => {
  const parts = address.split('/');
  if (parts.some(part => !part || part === '.' || part === '..')) {
    throw new Error(`${address} is no address of a file.`);
  }
  return [root.replace(/[\\/]$/, ''), ...parts].join(separatorOf(root));
};
/** the folder a program is in, and where that is in the project: at the link that leads to it, or empty for the
    project's own folder */
interface Home {
  readonly root: string;
  readonly at: string;
}
/** an address from the project's root as a path of this computer; undefined for one that is not in the folder */
export const pathOf = ({ root, at }: Home, address: string): string | undefined => {
  if (at && !address.startsWith(at + '/')) {
    return undefined;
  }
  return pathIn(root, at ? address.slice(at.length + 1) : address);
};
/* a source the debugger names, with its address from the project's root beside its path */
export const withAddress = (
  { root, at }: Home,
  source: { path?: string } | undefined,
): { path?: string } | { address: string | undefined; path?: string } | undefined => {
  if (!source?.path) {
    return source;
  }
  const address = addressIn(root, source.path);
  return { ...source, address: at && address ? `${at}/${address}` : address };
};

const args = (properties: AgentParameters['properties'], required: readonly string[] = []): AgentParameters => ({
  type: 'object',
  properties,
  required,
});
const SESSION = {
  type: 'string',
  description: 'The session the program is debugged in, as debug_start answered it.',
  minLength: 1,
  maxLength: 80,
} as const;
const THREAD = {
  type: 'integer',
  description: 'The thread, as the debugger numbers it; the one that stopped where none is given.',
  minimum: 0,
} as const;
const FRAME = {
  type: 'integer',
  description: 'The frame of the call stack, by the id debug_stack gives it; the top one where none is given.',
  minimum: 0,
} as const;
const SECONDS = {
  type: 'integer',
  description: `How long to wait for the program to stop at a breakpoint or end, in seconds; ${WAIT_S} where none is given.`,
  minimum: 1,
  maximum: MOST_WAIT_S,
} as const;
const FILE = {
  type: 'string',
  description: "The file, by its path from the project's root with forward slashes, as list_items shows it.",
  minLength: 1,
  maxLength: 1000,
} as const;
const LINES = {
  type: 'array',
  description: 'The lines of the file, from 1.',
  items: { type: 'integer', minimum: 1 },
  maxItems: 1000,
} as const;

/* wakes what waits for a session to stop or end */
function woken(session: Session): void {
  for (const wake of [...session.waiting]) {
    wake();
  }
}
/* what the program wrote, kept for the agent: the end of it */
function heardIn(session: Session, text: string): void {
  session.heard = (session.heard + text).slice(-MOST_HEARD);
}
/* the session ended: it is no longer kept, the pages are told, and what waits is woken */
function endOf(session: Session): void {
  if (session.state === 'ended') {
    return;
  }
  session.state = 'ended';
  session.stopped = undefined;
  sessions.delete(session.id);
  ended.set(
    session.id,
    `The program ended${session.code === undefined ? '' : ` with exit code ${session.code}`}.${heardSaid(session)}`,
  );
  if (ended.size > MOST_ENDED) {
    ended.delete(ended.keys().next().value ?? '');
  }
  session.push(DEBUG, { session: session.id, event: 'terminated', body: {} } satisfies DebugTold);
  woken(session);
}
/* what the debugger told: kept by the session, and told to the pages with the addresses of its sources */
function heard(session: Session, event: string, body: unknown): void {
  const said = (body ?? {}) as Record<string, unknown> & {
    source?: { path?: string };
    breakpoint?: { source?: { path?: string } };
  };
  switch (event) {
    case 'stopped':
      session.state = 'stopped';
      session.stopped = {
        thread: Number(said.threadId ?? 0),
        reason: asText(said.reason, 'pause'),
        ...(typeof said.text === 'string' || typeof said.description === 'string'
          ? { text: String(said.text ?? said.description) }
          : {}),
      };
      break;
    case 'continued':
      session.state = 'running';
      session.stopped = undefined;
      break;
    case 'output':
      if (typeof said.output === 'string' && said.category !== 'telemetry') {
        heardIn(session, said.output);
      }
      break;
    case 'exited':
      session.code = typeof said.exitCode === 'number' ? said.exitCode : undefined;
      break;
    case 'terminated':
      endOf(session);
      return;
  }
  session.push(DEBUG, {
    session: session.id,
    event,
    body:
      event === 'breakpoint' && said.breakpoint
        ? { ...said, breakpoint: { ...said.breakpoint, source: withAddress(session, said.breakpoint.source) } }
        : event === 'output'
          ? { ...said, source: withAddress(session, said.source) }
          : body,
  } satisfies DebugTold);
  woken(session);
}

/* starts a session of the program of an item with the tool's launcher */
async function started(
  launcher: DebugLauncher,
  tool: ToolDeclaring,
  given: Readonly<Record<string, unknown>>,
  host: ToolServiceHost,
  by: Session['by'],
): Promise<Session> {
  const { where, offered } = host;
  if (!where || !offered.processes) {
    throw new Error(
      `Debugging needs Plicea on your own computer: the online version runs no programs, so ${launcher.what} cannot be debugged.`,
    );
  }
  const id = newShortGuid();
  let session: Session | undefined;
  /* what the debugger tells before its session is made is told once it is */
  const early: Array<[string, unknown]> = [];
  let over = false as boolean;
  const telling: DebugTelling = {
    told: (event, body) => {
      session ? heard(session, event, body) : void early.push([event, body]);
    },
    ended: () => {
      session ? endOf(session) : void (over = true);
    },
  };
  const launched = await launcher.start(given, host, telling);
  session = {
    id,
    item: host.item,
    root: where.root,
    at: where.at ?? '',
    by,
    debugger: launched.debugger,
    program: launched.program,
    io: host.io(tool),
    push: host.push,
    state: 'running',
    heard: '',
    waiting: new Set(),
  };
  sessions.set(id, session);
  for (const [event, body] of early.splice(0)) {
    heard(session, event, body);
  }
  if (over) {
    endOf(session);
  }
  return session;
}

/* the session of an item, or why there is none */
function sessionOf(id: string, item?: string): Session {
  const one = sessions.get(id);
  if (!one || (item !== undefined && one.item !== item)) {
    throw new Error(ended.get(id) ?? 'That program is no longer debugged: debug_start starts it again.');
  }
  return one;
}

/* asks the debugger of a session, with the addresses of the files it names */
async function asked(
  session: Session,
  command: DebugAsk,
  given: {
    thread?: number;
    frame?: number;
    reference?: number;
    address?: string;
    lines?: readonly number[];
    expression?: string;
  },
): Promise<unknown> {
  const { debugger: dap } = session;
  const { thread, frame, reference, address, lines, expression } = given;
  switch (command) {
    case 'setBreakpoints': {
      if (!address) {
        throw new Error('Breakpoints are set in a file, by its address.');
      }
      const path = pathOf(session, address);
      if (path === undefined) {
        /* a file of another folder than the one its program is in is none of the program's */
        return { breakpoints: (lines ?? []).map(line => ({ line, verified: false })) };
      }
      const answer = await dap.ask<{ breakpoints?: Array<{ source?: { path?: string } }> }>('setBreakpoints', {
        source: { path },
        breakpoints: (lines ?? []).map(line => ({ line })),
      });
      return {
        breakpoints: (answer.breakpoints ?? []).map(point => ({
          ...point,
          source: withAddress(session, point.source),
        })),
      };
    }
    case 'stackTrace': {
      const answer = await dap.ask<{ stackFrames?: Array<{ source?: { path?: string } }> }>('stackTrace', {
        threadId: thread ?? 0,
        startFrame: 0,
        levels: 200,
      });
      return {
        stackFrames: (answer.stackFrames ?? []).map(one => ({ ...one, source: withAddress(session, one.source) })),
      };
    }
    case 'configurationDone':
    case 'threads':
      return dap.ask(command, {});
    case 'scopes':
      return dap.ask('scopes', { frameId: frame ?? 0 });
    case 'variables':
      return dap.ask('variables', { variablesReference: reference ?? 0 });
    case 'evaluate':
      if (!expression) {
        throw new Error('Nothing was given to evaluate.');
      }
      return dap.ask('evaluate', { expression, frameId: frame, context: 'watch' });
    case 'pause':
      return dap.ask('pause', { threadId: thread ?? 0 });
    default: {
      /* the program runs again until it stops, whether or not the debugger says so */
      const answer = await dap.ask(command, { threadId: thread ?? 0 });
      if (session.state === 'stopped') {
        session.state = 'running';
        session.stopped = undefined;
      }
      return answer;
    }
  }
}

/* ends a session's debugger and its program */
async function stopped(session: Session): Promise<void> {
  await Promise.race([
    session.debugger.ask('disconnect', { terminateDebuggee: true }).catch(ignored('ide-debug/sessions')),
    new Promise(done => setTimeout(done, END_MS)),
  ]);
  session.debugger.stop();
}

/** The calls the page of a tool debugs the program of an item with: debug starts it under the tool's debugger,
    debugAsk asks the debugger, debugStop ends it. */
export function debugCalls(tool: ToolDeclaring, launcher: DebugLauncher): ToolCalls {
  const debug: ToolCall<Record<string, unknown>, DebugStarted> = {
    title: `Debug ${launcher.what}`,
    arguments: args(launcher.arguments ?? {}, launcher.required),
    async run(given, host) {
      const session = await started(launcher, tool, given, host, 'page');
      return { session: session.id, program: session.program };
    },
  };
  const debugAsk: ToolCall<
    {
      session: string;
      command: DebugAsk;
      thread?: number;
      frame?: number;
      reference?: number;
      address?: string;
      lines?: number[];
      expression?: string;
    },
    unknown
  > = {
    title: 'Ask the debugger of a program that is debugged',
    arguments: args(
      {
        session: { ...SESSION, description: 'The session the program is debugged in, as debug answered it.' },
        command: { type: 'string', description: 'What is asked of the debugger.', enum: DEBUG_ASKS },
        thread: { type: 'integer', description: 'The thread it is asked of, as the debugger numbers it.', minimum: 0 },
        frame: { type: 'integer', description: 'The frame of the call stack it is asked of.', minimum: 0 },
        reference: {
          type: 'integer',
          description: 'The variables asked for, by the reference the debugger gave them.',
          minimum: 0,
        },
        address: {
          type: 'string',
          description: "The file the breakpoints are of, by its address from the project's root.",
          minLength: 1,
          maxLength: 1000,
        },
        lines: { ...LINES, description: 'The lines of the file the breakpoints are on, from 1.' },
        expression: { type: 'string', description: 'What is evaluated.', minLength: 1, maxLength: 2000 },
      },
      ['session', 'command'],
    ),
    run: ({ session, command, ...given }) => asked(sessionOf(session), command, given),
  };
  const debugStop: ToolCall<{ session: string }, { stopped: boolean }> = {
    title: 'Stop debugging a program',
    arguments: args({ session: { ...SESSION, description: 'The session the program is debugged in.' } }, ['session']),
    async run({ session }) {
      const one = sessions.get(session);
      if (!one) {
        return { stopped: false };
      }
      await stopped(one);
      return { stopped: true };
    },
  };
  return { debug, debugAsk, debugStop, ...agentCalls(tool, launcher) };
}

/* waits until a session's program stopped or ended, or the time is up */
function settled(session: Session, seconds: number): Promise<void> {
  if (session.state !== 'running') {
    return Promise.resolve();
  }
  return new Promise(done => {
    const wake = () => {
      if (session.state !== 'running') {
        clearTimeout(timer);
        session.waiting.delete(wake);
        done();
      }
    };
    const timer = setTimeout(() => {
      session.waiting.delete(wake);
      done();
    }, seconds * 1000);
    session.waiting.add(wake);
  });
}

/* a value as the agent is told it: short enough to read */
const short = (value: string): string => (value.length > MOST_VALUE ? `${value.slice(0, MOST_VALUE - 3)}...` : value);
/* what the program wrote since the agent was last told, said once */
function heardSaid(session: Session): string {
  const text = session.heard.trimEnd();
  session.heard = '';
  return text ? `\n\nWhat the program wrote:\n${text}` : '';
}

interface Frame {
  readonly id: number;
  readonly name: string;
  readonly line: number;
  readonly source?: { readonly path?: string; readonly address?: string };
}
/* a frame of the call stack in words: its function, its file and line */
const frameSaid = (frame: Frame): string =>
  `${frame.name} at ${frame.source?.address ?? frame.source?.path ?? 'code without a file'}:${frame.line} (frame ${frame.id})`;
/* the text of a line of a file of this computer, where it can be read */
async function lineOf(session: Session, path: string | undefined, line: number): Promise<string | undefined> {
  if (!path) {
    return undefined;
  }
  try {
    const text = new TextDecoder().decode(await session.io.files.read(path));
    return text.split(/\r?\n/)[line - 1]?.trim();
  } catch {
    return undefined;
  }
}
/* the frames of a thread's call stack */
async function framesOf(session: Session, thread: number): Promise<Frame[]> {
  const answer = (await asked(session, 'stackTrace', { thread })) as { stackFrames?: Frame[] };
  return answer.stackFrames ?? [];
}

/* where a session's program is, in words: where it stopped, the line and the call stack there, or that it runs or
   ended, and what it wrote since the agent was last told */
async function stateSaid(session: Session, waited?: number): Promise<string> {
  if (session.state === 'ended') {
    return ended.get(session.id) ?? 'The program ended.';
  }
  if (session.state === 'running' || !session.stopped) {
    return `The program runs${waited ? `: it did not stop within ${waited} seconds` : ''}. debug_wait waits for it to stop at a breakpoint, debug_pause pauses it, and debug_stop ends it.${heardSaid(session)}`;
  }
  const { thread, reason, text } = session.stopped;
  const frames = await framesOf(session, thread).catch(() => []);
  const top = frames[0];
  const line = top ? await lineOf(session, top.source?.path, top.line) : undefined;
  const why = `${reason}${text ? `: ${text}` : ''}`;
  return [
    top
      ? `The program stopped (${why}) in thread ${thread}, at ${frameSaid(top)}.`
      : `The program stopped (${why}) in thread ${thread}.`,
    line ? `The line: ${line}` : '',
    frames.length > 1
      ? `The call stack:\n${frames
          .slice(0, MOST_FRAMES)
          .map(one => `- ${frameSaid(one)}`)
          .join('\n')}`
      : '',
    'debug_variables reads the variables there, debug_evaluate evaluates an expression, and debug_step and debug_continue go on.',
  ]
    .filter(Boolean)
    .join('\n')
    .concat(heardSaid(session));
}

/* refuses a file breakpoints are not set in, by its ending */
function takenIn(launcher: DebugLauncher, file: string): void {
  if (!launcher.takes.some(ending => file.toLowerCase().endsWith(ending))) {
    throw new Error(
      `${file} takes no breakpoints: ${launcher.what} is debugged in ${launcher.takes.join(', ')} files.`,
    );
  }
}

/* sets the breakpoints of a file, in words: on which lines the debugger found code */
async function breakpointsSaid(
  session: Session,
  launcher: DebugLauncher,
  file: string,
  lines: readonly number[],
): Promise<string> {
  takenIn(launcher, file);
  const answer = (await asked(session, 'setBreakpoints', { address: file, lines })) as {
    breakpoints?: Array<{ verified?: boolean; line?: number }>;
  };
  if (!lines.length) {
    return `No breakpoints in ${file}.`;
  }
  const points = lines.map((line, at) => ({ line, verified: !!answer.breakpoints?.[at]?.verified }));
  const found = points.filter(one => one.verified).map(one => one.line);
  const waiting = points.filter(one => !one.verified).map(one => one.line);
  return [
    `Breakpoints in ${file} on line ${lines.join(', ')}.`,
    found.length && waiting.length ? `The debugger found code on line ${found.join(', ')}.` : '',
    waiting.length
      ? `On line ${waiting.join(', ')} it found no code yet: it stops there once that code is loaded, if the line holds code.`
      : '',
  ]
    .filter(Boolean)
    .join(' ');
}

interface Breakpoints {
  readonly file: string;
  readonly lines: readonly number[];
}
/* the thread a step or a continue is of: the one given, else the one that stopped */
const threadOf = (session: Session, thread?: number): number => thread ?? session.stopped?.thread ?? 0;

/* lets a program that stopped go on, by a step or until it stops again, and says where it is then */
async function goneOn(
  session: Session,
  command: 'continue' | 'next' | 'stepIn' | 'stepOut',
  thread: number | undefined,
  seconds: number,
): Promise<string> {
  if (session.state !== 'stopped') {
    throw new Error('The program has not stopped: debug_pause pauses it, debug_wait waits for it to stop.');
  }
  await asked(session, command, { thread: threadOf(session, thread) });
  await settled(session, seconds);
  return stateSaid(session, seconds);
}

/* the variables of a reference in words, each with its type, its value and its own reference where it has members */
async function variablesSaid(session: Session, reference: number): Promise<string[]> {
  const answer = (await asked(session, 'variables', { reference })) as {
    variables?: Array<{ name: string; value: string; type?: string; variablesReference?: number }>;
  };
  const all = answer.variables ?? [];
  return [
    ...all
      .slice(0, MOST_VARIABLES)
      .map(
        variable =>
          `- ${variable.name}${variable.type ? ` (${variable.type})` : ''} = ${short(variable.value)}${variable.variablesReference ? ` [reference ${variable.variablesReference}]` : ''}`,
      ),
    ...(all.length > MOST_VARIABLES ? [`... and ${all.length - MOST_VARIABLES} more.`] : []),
  ];
}

/* The calls the agent a person set debugs with (ToolCall.agent), named after the tool's agent form: they start a
   session with breakpoints, wait for the program to stop, step it, read its call stack and variables, evaluate, and
   stop it, and answer each in words, with where the program is afterwards. */
function agentCalls(tool: ToolDeclaring, launcher: DebugLauncher): ToolCalls {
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
      const live = [...sessions.values()].find(one => one.item === host.item && one.by === 'agent');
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
  const debug_evaluate: ToolCall<{ session: string; expression: string; frame?: number }, string> = {
    title: 'Evaluate an expression in a program that stopped',
    arguments: args(
      {
        session: SESSION,
        expression: {
          type: 'string',
          description: 'What to evaluate, in the language of the program, as a variable, a member or a call.',
          minLength: 1,
          maxLength: 2000,
        },
        frame: FRAME,
      },
      ['session', 'expression'],
    ),
    async run({ session: id, expression, frame }, host) {
      const session = sessionOf(id, host.item);
      if (session.state !== 'stopped') {
        throw new Error('The program has not stopped: an expression is evaluated where it stopped.');
      }
      const at = frame ?? (await framesOf(session, threadOf(session)))[0]?.id;
      const answer = (await asked(session, 'evaluate', { expression, ...(at === undefined ? {} : { frame: at }) })) as {
        result?: string;
        type?: string;
        variablesReference?: number;
      };
      return `${expression}${answer.type ? ` (${answer.type})` : ''} = ${short(answer.result ?? '')}${answer.variablesReference ? ` [reference ${answer.variablesReference}]` : ''}`;
    },
    agent: {
      description:
        'Evaluates an expression where the program stopped, in a frame of its call stack, and says its value. A call it makes runs in the program.',
      meta: {
        title: 'Evaluate an expression',
        effect: { does: 'reads' },
        examples: [{ session: 'the session', expression: 'items.Count' }],
      },
      said: answer => answer,
    },
  };
  const debug_stop: ToolCall<{ session: string }, string> = {
    title: 'Stop debugging a program for the agent',
    arguments: args({ session: SESSION }, ['session']),
    async run({ session: id }, host) {
      const session = sessions.get(id);
      if (!session || session.item !== host.item) {
        return ended.get(id) ?? 'That program is no longer debugged.';
      }
      await stopped(session);
      endOf(session);
      return `Debugging ended. ${ended.get(id) ?? ''}`.trim();
    },
    agent: {
      description: 'Ends the program that is debugged, and its debugger.',
      meta: { title: 'Stop debugging', effect: { does: 'removes' } },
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
    debug_evaluate,
    debug_stop,
  };
}

/** Ends every program that is debugged, as when the tool that debugs them is unloaded. */
export async function stopEveryDebugging(): Promise<void> {
  await Promise.all([...sessions.values()].map(one => stopped(one).catch(ignored('ide-debug/sessions'))));
}
