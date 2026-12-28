/* What is debugged now, through the connection a tool handed the IDE to its debugger (HostDebug.start): whether the
   program runs or stopped, the threads, the call stack of the thread that stopped, the variables of the frame that is
   chosen, and what the debugger made of each breakpoint. What the program writes shows in the Console tool window
   (ide-console). Nothing here knows which debugger
   runs or what it is asked in its own words: the connection says it in the IDE's (DebugConnection).

   When the program stops, the file of the frame it stopped in is opened at that line, as a JetBrains IDE does; the
   code editor marks the line (marks). A failure is said in the Problems, never in a notice of its own. */
import type {
  DebugBreakpoint,
  DebugConnection,
  DebugEvent,
  DebugFrame,
  DebugScope,
  DebugThread,
  DebugVariable,
  HostDebug,
  PageDebug,
} from '../../../../../core/client/portal/tool/kit';
import { openOutput, showOutput, type Writing } from '../../../ide-console/0.0.1/client/public';
import { Breakpoints, type Kept } from './breakpoints';
import { changed, marked, page, read } from './reach';
import { present } from '../../../../../core/platform/present';
import { ignored } from '../../../../../core/log';

/** A scope of the frame that is chosen, with its variables once they were read. */
export interface ShownScope {
  readonly scope: DebugScope;
  readonly variables?: readonly DebugVariable[] | undefined;
}
/** What the Debug tool window shows. */
export interface Debugged {
  readonly name: string;
  readonly state: 'starting' | 'running' | 'stopped' | 'ended';
  /* why it stopped, as the debugger says it (breakpoint, step, pause, exception) */
  readonly reason?: string | undefined;
  readonly thread?: number;
  readonly threads: readonly DebugThread[];
  readonly frames: readonly DebugFrame[];
  readonly frame?: number | undefined;
  readonly scopes: readonly ShownScope[];
  /* the variables of the variables that were opened, by their reference */
  readonly opened: ReadonlyMap<number, readonly DebugVariable[]>;
}

interface Session {
  readonly connection: DebugConnection;
  /* what the program writes and the debugger says, in the Console tool window */
  readonly output: Writing;
  shown: Debugged;
  /* what the debugger made of the breakpoints of each file, by address and line */
  readonly verified: Map<string, Map<number, boolean>>;
  /* stops hearing the debugger */
  off: () => void;
}

/* what the console calls what a program that is debugged writes */
const OUTPUT = { key: 'debug', label: 'Debug' };

let session: Session | null = null;
/* the breakpoints of the project that is open, by its root's id */
let held: { root: string; breakpoints: Breakpoints } | null = null;

const breakpoints = (): Breakpoints | null => {
  const reach = page();
  if (!reach) {
    return null;
  }
  const root = reach.model.root().id;
  if (held?.root !== root) {
    const name = `debug-breakpoints-${root}`;
    held = {
      root,
      breakpoints: new Breakpoints(reach.looks.get(name), (kept: Kept | null) => {
        reach.looks.set(name, kept);
      }),
    };
  }
  return held.breakpoints;
};

const said = (error: unknown): string => (error instanceof Error ? error.message : String(error));
/* a failure of debugging, in the Problems */
const failed = (error: unknown): void => void page()?.failed(`Debugging failed: ${said(error)}`);

const show = (change: Partial<Debugged>): void => {
  if (!session) {
    return;
  }
  session.shown = { ...session.shown, ...change };
  /* where the program stopped is marked in the code editor too */
  if ('state' in change || 'frame' in change) {
    marked();
  } else {
    changed();
  }
};

/* the breakpoints of a file, set in the program that is debugged where it takes the file */
async function setIn(address: string): Promise<void> {
  const one = session;
  if (!one || one.shown.state === 'ended' || !one.connection.takes(address)) {
    return;
  }
  const lines = breakpoints()?.lines(address) ?? [];
  try {
    const taken = await one.connection.breakpoints(address, lines);
    one.verified.set(address, new Map(lines.map((line, at) => [line, taken[at]?.verified ?? false])));
    marked();
  } catch (error) {
    failed(error);
  }
}

/* the scopes of a frame, with the variables of the first, which a JetBrains IDE shows opened */
async function choose(frame: DebugFrame, open: boolean): Promise<void> {
  const one = session;
  if (!one) {
    return;
  }
  show({ frame: frame.id, scopes: [], opened: new Map() });
  if (open && frame.address) {
    void page()?.openAsText(frame.address, { line: frame.line, column: frame.column });
  }
  try {
    const scopes = await one.connection.scopes(frame.id);
    const first = scopes[0];
    const variables = first ? await one.connection.variables(first.reference) : undefined;
    if (session !== one || one.shown.frame !== frame.id) {
      return;
    }
    show({ scopes: scopes.map((scope, at) => (at === 0 ? { scope, variables } : { scope })) });
  } catch (error) {
    failed(error);
  }
}

async function stopped(thread: number, reason: string, text?: string): Promise<void> {
  const one = session;
  if (!one) {
    return;
  }
  show({ state: 'stopped', reason: text ? `${reason}: ${text}` : reason, thread, frames: [], scopes: [] });
  try {
    const [threads, frames] = await Promise.all([one.connection.threads(), one.connection.frames(thread)]);
    if (session !== one || one.shown.state !== 'stopped') {
      return;
    }
    show({ threads, frames });
    /* the first frame that is in a file of the project, which is where the person's code is */
    const top = frames.find(frame => frame.address) ?? frames[0];
    if (top) {
      await choose(top, true);
    }
  } catch (error) {
    failed(error);
  }
}

function heard(event: DebugEvent): void {
  const one = session;
  if (!one) {
    return;
  }
  switch (event.type) {
    case 'stopped':
      return void stopped(event.thread, event.reason, event.text);
    case 'resumed': {
      show({ state: 'running', reason: undefined, frames: [], frame: undefined, scopes: [], opened: new Map() });
      return;
    }
    case 'output': {
      one.output.write(event.text, event.err);
      return;
    }
    case 'breakpoint': {
      const lines = one.verified.get(event.address) ?? new Map<number, boolean>();
      lines.set(event.line, event.verified);
      one.verified.set(event.address, lines);
      marked();
      return;
    }
    case 'ended':
      one.output.ended(event.code);
      one.off();
      {
        show({ state: 'ended', frames: [], frame: undefined, scopes: [], opened: new Map(), threads: [] });
        return;
      }
  }
}

/** What the tools ask of debugging (ToolHost.debug). */
export const debugging: HostDebug = {
  async start(connection) {
    const reach = page();
    if (!reach || (session && session.shown.state !== 'ended')) {
      return false;
    }
    const one: Session = {
      connection,
      output: openOutput({ id: connection.item, name: connection.name }, { ...OUTPUT, stop }),
      verified: new Map(),
      off: () => undefined,
      shown: {
        name: connection.name,
        state: 'starting',
        threads: [],
        frames: [],
        scopes: [],
        opened: new Map(),
      },
    };
    session = one;
    one.off = connection.on(heard);
    changed();
    reach.windows.show('debug');
    try {
      for (const [address] of breakpoints()?.all() ?? []) {
        await setIn(address);
      }
      await connection.ready();
      if (session === one && one.shown.state === 'starting') {
        show({ state: 'running' });
      }
      return true;
    } catch (error) {
      failed(error);
      void connection.stop().catch(ignored('ide-debug/session'));
      heard({ type: 'ended' });
      return true;
    }
  },
  debugging: () => !!session && session.shown.state !== 'ended',
};

/** What the code editor asks (PageDebug). */
export const marks: PageDebug = {
  takes(address) {
    const reach = page();
    if (!reach) {
      return false;
    }
    const name = address.toLowerCase();
    return reach.kinds.all().some(kind => kind.debugs?.some(ending => name.endsWith(ending.toLowerCase())));
  },
  marks(address) {
    read();
    const lines = breakpoints()?.lines(address) ?? [];
    const live = session && session.shown.state !== 'ended' && session.connection.takes(address);
    const verified = live ? present(session, 'session').verified.get(address) : undefined;
    const shown: DebugBreakpoint[] = lines.map(line => ({ line, verified: live ? !!verified?.get(line) : true }));
    const frame =
      session?.shown.state === 'stopped'
        ? session.shown.frames.find(one => one.id === present(session, 'session').shown.frame)
        : undefined;
    return { breakpoints: shown, stopped: frame?.address === address ? frame.line : undefined };
  },
  toggle(address, line) {
    breakpoints()?.toggle(address, line);
    marked();
    void setIn(address);
  },
};

/* ---- what the Debug tool window does ------------------------------------------------------------------------------ */

/** What is debugged now, or was last; null where nothing was. */
export const debugged = (): Debugged | null => {
  read();
  return session?.shown ?? null;
};
/** Every breakpoint of the project, by file. */
export const allBreakpoints = (): ReadonlyArray<readonly [string, readonly number[]]> => {
  read();
  return breakpoints()?.all() ?? [];
};
/* Takes a breakpoint away from a line of a file. */
export function removeBreakpoint(address: string, line: number): void {
  breakpoints()?.remove(address, line);
  marked();
  void setIn(address);
}

/** A step of the program that stopped, or of the thread that is chosen: resume, pause or step. */
export function step(what: 'resume' | 'pause' | 'stepOver' | 'stepInto' | 'stepOut'): void {
  const one = session;
  if (!one || one.shown.state === 'ended') {
    return;
  }
  const thread = one.shown.thread ?? one.shown.threads[0]?.id ?? 0;
  void one.connection[what](thread).catch(failed);
}
/* Stops the program that is debugged. */
export function stop(): void {
  const one = session;
  if (!one || one.shown.state === 'ended') {
    return;
  }
  void one.connection.stop().catch(failed);
}
/** Chooses a frame of the call stack: its variables show, and its file opens at its line. */
export function chooseFrame(id: number): void {
  const frame = session?.shown.frames.find(one => one.id === id);
  if (frame) {
    void choose(frame, true);
  }
}
/** Opens the variables of a variable, or closes them. */
export async function toggleVariable(reference: number): Promise<void> {
  const one = session;
  if (!one || !reference) {
    return;
  }
  const opened = new Map(one.shown.opened);
  if (opened.has(reference)) {
    opened.delete(reference);
    show({ opened });
    return;
  }
  try {
    const variables = await one.connection.variables(reference);
    if (session !== one) {
      return;
    }
    show({ opened: new Map(one.shown.opened).set(reference, variables) });
  } catch (error) {
    failed(error);
  }
}
/** Reads the variables of a scope that was not opened yet, or closes them. */
export async function toggleScope(reference: number): Promise<void> {
  const one = session;
  if (!one) {
    return;
  }
  const at = one.shown.scopes.findIndex(shown => shown.scope.reference === reference);
  const scope = one.shown.scopes[at];
  if (!scope) {
    return;
  }
  const scopes = [...one.shown.scopes];
  if (scope.variables) {
    scopes[at] = { scope: scope.scope };
    show({ scopes });
    return;
  }
  try {
    const variables = await one.connection.variables(reference);
    if (session !== one) {
      return;
    }
    scopes[at] = { scope: scope.scope, variables };
    show({ scopes });
  } catch (error) {
    failed(error);
  }
}
/** Shows what the program that is debugged writes. */
export const showWritten = (): void => {
  if (session) {
    showOutput(session.connection.item, OUTPUT.key);
  }
};

/** For the tests: forgets what was debugged and the breakpoints read. */
export function forget(): void {
  session?.off();
  session = null;
  held = null;
}
