/* The sessions of the debugger that are kept: starting one, asking it, waiting for it and ending it. */
import type { AgentSchema } from '../../../../../core/platform/service/agent';
import type { ToolServiceHost, ToolCallIo, ToolDeclaring } from '../../../../../core/platform/service/tool-service';
import { DEBUG, type DebugTold, type DebugAsk } from '../told';
import { asText } from '../../../../../core/platform/texts/as-text';
import { newShortGuid } from '../../../../../core/platform/ids';
import { ignored } from '../../../../../core/log';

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
export interface Session {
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

export const MOST_ENDED = 20;

/* the most of what a program wrote that is kept for the agent: the end of it */
export const MOST_HEARD = 6000;

/* how long a debugger is given to end once asked */
export const END_MS = 3_000;

/* the folder of a path, and the separator it uses */
export const separatorOf = (path: string): string => (path.includes('\\') && !path.includes('/') ? '\\' : '/');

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
export interface Home {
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

/* wakes what waits for a session to stop or end */
export function woken(session: Session): void {
  for (const wake of [...session.waiting]) {
    wake();
  }
}

/* what the program wrote, kept for the agent: the end of it */
export function heardIn(session: Session, text: string): void {
  session.heard = (session.heard + text).slice(-MOST_HEARD);
}

/* the session ended: it is no longer kept, the pages are told, and what waits is woken */
export function endOf(session: Session): void {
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
export function heard(session: Session, event: string, body: unknown): void {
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
export async function started(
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
export function sessionOf(id: string, item?: string): Session {
  const one = sessions.get(id);
  if (!one || (item !== undefined && one.item !== item)) {
    throw new Error(ended.get(id) ?? 'That program is no longer debugged: debug_start starts it again.');
  }
  return one;
}

/* asks the debugger of a session, with the addresses of the files it names */
export async function asked(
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
export async function stopped(session: Session): Promise<void> {
  await Promise.race([
    session.debugger.ask('disconnect', { terminateDebuggee: true }).catch(ignored('ide-debug/sessions')),
    new Promise(done => setTimeout(done, END_MS)),
  ]);
  session.debugger.stop();
}

/* waits until a session's program stopped or ended, or the time is up */
export function settled(session: Session, seconds: number): Promise<void> {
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

/* what the program wrote since the agent was last told, said once */
export function heardSaid(session: Session): string {
  const text = session.heard.trimEnd();
  session.heard = '';
  return text ? `\n\nWhat the program wrote:\n${text}` : '';
}

/** The sessions that are kept now. */
export const keptSessions = (): readonly Session[] => [...sessions.values()];

/** The session with an id, where it is still kept. */
export const sessionWith = (id: string): Session | undefined => sessions.get(id);

/** What is said of a session that ended, for as long as that is kept. */
export const endedSaid = (id: string): string | undefined => ended.get(id);
