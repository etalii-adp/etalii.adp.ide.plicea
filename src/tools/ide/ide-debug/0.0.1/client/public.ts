/* What a tool's page debugs the program of an item with (Peter, 2026-12-21: "all specifics should come from the tool"):
   its service starts the program under the tool's debugger (the calls of ../sessions.ts), and the IDE is handed a
   connection to that debugger in its own words (DebugConnection), which keeps the breakpoints, shows where the program
   stopped and steps it (the Debug tool window). What the Debug Adapter Protocol calls things is said here and nowhere
   else in the IDE; which debugger it is, and what is done before, as a build, is the tool's. A failure is said in the
   Problems, as a failure of the item, and where the program could not be started the Problems are shown. */
import type {
  DebugBreakpoint,
  DebugConnection,
  DebugEvent,
  DebugFrame,
  Item,
  ToolHost,
} from '../../../../../core/client/portal/tool/kit';
import { DEBUG, type DebugAsk, type DebugStarted, type DebugTold } from '../told';
import { showProblems } from './reach';
import { asText } from '../../../../../core/platform/texts/as-text';
import { ignored } from '../../../../../core/log';

/* what the protocol answers, as far as the IDE needs it */
interface Source {
  readonly address?: string;
}
interface DapBreakpoint {
  readonly id?: number;
  readonly verified?: boolean;
  readonly line?: number;
  readonly source?: Source;
}
interface DapFrame {
  readonly id: number;
  readonly name: string;
  readonly line: number;
  readonly column?: number;
  readonly source?: Source;
}

/** What the IDE is told of a protocol's event; undefined for what it is not told (modules, threads). The breakpoints a
    debugger knows by id are named by their file and line through `known`. */
export function eventOf(
  event: string,
  body: unknown,
  known: ReadonlyMap<number, { address: string; line: number }>,
  exit: { code?: number | undefined },
): DebugEvent | undefined {
  const said = (body ?? {}) as Record<string, unknown>;
  switch (event) {
    case 'stopped':
      return {
        type: 'stopped',
        thread: Number(said.threadId ?? 0),
        reason: asText(said.reason, 'paused'),
        ...(typeof said.description === 'string' || typeof said.text === 'string'
          ? { text: String(said.text ?? said.description) }
          : {}),
      };
    case 'continued':
      return { type: 'resumed', ...(typeof said.threadId === 'number' ? { thread: said.threadId } : {}) };
    case 'output':
      if (said.category === 'telemetry' || typeof said.output !== 'string') {
        return undefined;
      }
      return { type: 'output', text: said.output, err: said.category === 'stderr' };
    case 'breakpoint': {
      const point = (said.breakpoint ?? {}) as DapBreakpoint;
      const where =
        point.source?.address && point.line
          ? { address: point.source.address, line: point.line }
          : point.id !== undefined
            ? known.get(point.id)
            : undefined;
      return where ? { type: 'breakpoint', ...where, verified: !!point.verified } : undefined;
    }
    case 'exited':
      exit.code = typeof said.exitCode === 'number' ? said.exitCode : undefined;
      return undefined;
    case 'terminated':
      return { type: 'ended', ...(exit.code === undefined ? {} : { code: exit.code }) };
    default:
      return undefined;
  }
}

/** A frame of the call stack, in the IDE's words. */
export const frameOf = (frame: DapFrame): DebugFrame => ({
  id: frame.id,
  name: frame.name,
  line: frame.line,
  ...(frame.column ? { column: frame.column } : {}),
  ...(frame.source?.address ? { address: frame.source.address } : {}),
});

/* whether a file, by its address, is one breakpoints are set in: it has one of the endings */
const takerOf =
  (endings: readonly string[]) =>
  (address: string): boolean =>
    endings.some(ending => address.toLowerCase().endsWith(ending));

/** Whether a program is debugged in the page already, said in the Problems of an item where one is. */
export function debuggingAlready(host: ToolHost, item: Item): boolean {
  if (host.debug.debugging()) {
    host.problems.failed(item, 'A program is debugged already: stop it in the Debug tool window first.');
    return true;
  }
  return false;
}

/** Debugs the program of an item in the IDE, under the debugger its tool's service starts (the call debug, given
    what it takes, as the script of a package); type is the item's tool, as adp/code-dotnet-project, and endings those of
    the files breakpoints are set in, as '.cs', wherever they are in the project, since a program runs the code of what
    it uses too, and a breakpoint the debugger finds no code for stays unverified. */
export async function debugItem(
  host: ToolHost,
  item: Item,
  type: string,
  endings: readonly string[],
  given: Readonly<Record<string, unknown>> = {},
): Promise<void> {
  if (debuggingAlready(host, item)) {
    return;
  }
  const takes = takerOf(endings);
  const listeners = new Set<(event: DebugEvent) => void>();
  const known = new Map<number, { address: string; line: number }>();
  const exit: { code?: number } = {};
  /* what the debugger tells before the session is known is kept until it is */
  let session: string | undefined;
  const early: DebugTold[] = [];
  /* how often the program stopped or ended */
  let halts = 0;
  const tell = (told: DebugTold): void => {
    const event = eventOf(told.event, told.body, known, exit);
    if (event?.type === 'stopped' || event?.type === 'ended') {
      halts++;
    }
    if (event) {
      for (const listener of listeners) {
        listener(event);
      }
    }
    if (event?.type === 'ended') {
      off();
    }
  };
  const off = host.service.on(type, DEBUG, body => {
    const told = body as DebugTold;
    if (session === undefined) {
      early.push(told);
    } else if (told.session === session) {
      tell(told);
    }
  });
  let started: DebugStarted;
  try {
    started = await host.service.call<DebugStarted>(item, 'debug', { ...given });
  } catch (error) {
    off();
    host.problems.failed(item, error instanceof Error ? error.message : String(error));
    showProblems();
    return;
  }
  session = started.session;
  const ask = <T>(command: DebugAsk, args: Record<string, unknown> = {}): Promise<T> =>
    host.service.call<T>(item, 'debugAsk', { session: started.session, command, ...args });
  /* a step the debugger answers at once and tells of no further: the program runs again until it stops,
     which a short step does before its answer is here: the program stands there then, and is not said to run */
  const going =
    (command: DebugAsk) =>
    async (thread: number): Promise<void> => {
      const before = halts;
      await ask(command, { thread });
      if (halts !== before) {
        return;
      }
      for (const listener of listeners) {
        listener({ type: 'resumed', thread });
      }
    };
  const connection: DebugConnection = {
    name: item.name,
    item: item.id,
    takes,
    async breakpoints(address, lines): Promise<DebugBreakpoint[]> {
      const answer = await ask<{ breakpoints?: DapBreakpoint[] }>('setBreakpoints', { address, lines: [...lines] });
      return lines.map((line, at) => {
        const point = answer.breakpoints?.[at];
        if (point?.id !== undefined) {
          known.set(point.id, { address, line });
        }
        return { line, verified: !!point?.verified };
      });
    },
    ready: () => ask('configurationDone'),
    threads: async () =>
      ((await ask<{ threads?: Array<{ id: number; name: string }> }>('threads')).threads ?? []).map(one => ({
        id: one.id,
        name: one.name,
      })),
    frames: async thread =>
      ((await ask<{ stackFrames?: DapFrame[] }>('stackTrace', { thread })).stackFrames ?? []).map(frameOf),
    scopes: async frame =>
      (
        (await ask<{ scopes?: Array<{ name: string; variablesReference: number }> }>('scopes', { frame })).scopes ?? []
      ).map(one => ({ name: one.name, reference: one.variablesReference })),
    variables: async reference =>
      (
        (
          await ask<{ variables?: Array<{ name: string; value: string; type?: string; variablesReference?: number }> }>(
            'variables',
            { reference },
          )
        ).variables ?? []
      ).map(one => ({
        name: one.name,
        value: one.value,
        ...(one.type ? { type: one.type } : {}),
        reference: one.variablesReference ?? 0,
      })),
    resume: going('continue'),
    pause: async thread => void (await ask('pause', { thread })),
    stepOver: going('next'),
    stepInto: going('stepIn'),
    stepOut: going('stepOut'),
    stop: async () => void (await host.service.call(item, 'debugStop', { session: started.session })),
    on(listener) {
      listeners.add(listener);
      /* what came before the IDE listened */
      for (const told of early.splice(0)) {
        if (told.session === started.session) {
          tell(told);
        }
      }
      return () => void listeners.delete(listener);
    },
  };
  if (!(await host.debug.start(connection))) {
    off();
    await connection.stop().catch(ignored('ide-debug/public'));
    host.problems.failed(item, 'This page offers no debugging.');
  }
}
