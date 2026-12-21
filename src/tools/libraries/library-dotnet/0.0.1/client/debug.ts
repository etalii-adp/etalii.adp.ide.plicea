/* Debugging the program of a .NET project in the IDE (Peter, 2026-12-21: "all specifics should come from the tool"): the
   project is built in Debug, its service starts the program under netcoredbg (../debug-calls.ts), and the IDE is handed
   a connection to that debugger in its own words (DebugConnection), which keeps the breakpoints, shows where the
   program stopped and steps it (ide-debug). What the Debug Adapter Protocol calls things is said here and nowhere in
   the IDE. A failure is said in the Problems, as a failure of the project. */
import type {
  DebugBreakpoint,
  DebugConnection,
  DebugEvent,
  DebugFrame,
  Item,
  ToolHost,
} from '../../../../../core/client/common/tool/kit';
import { DEBUG, type DebugAsk, type DebugStarted, type DebugTold } from '../debug-calls';
import { dotnetOf } from './runner';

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

/* the files a .NET program is debugged in: C#, wherever it is in the project, since a program runs the code of the
   projects it references too, and a breakpoint the debugger finds no code for stays unverified */
const takes = (address: string): boolean => address.toLowerCase().endsWith('.cs');

/** What the IDE is told of a protocol's event; undefined for what it is not told (modules, threads). The breakpoints a
    debugger knows by id are named by their file and line through `known`. */
export function eventOf(
  event: string,
  body: unknown,
  known: ReadonlyMap<number, { address: string; line: number }>,
  exit: { code?: number },
): DebugEvent | undefined {
  const said = (body ?? {}) as Record<string, unknown>;
  switch (event) {
    case 'stopped':
      return {
        type: 'stopped',
        thread: Number(said.threadId ?? 0),
        reason: String(said.reason ?? 'paused'),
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

/** Builds a project in Debug and debugs its program in the IDE; type is the project's tool, as adp/code-net-project. */
export async function debugProject(host: ToolHost, item: Item, type: string): Promise<void> {
  if (host.debug.debugging()) {
    host.problems.failed(item, 'A program is debugged already: stop it in the Debug tool window first.');
    return;
  }
  /* the build says what it found wrong in the Problems itself */
  if (!(await dotnetOf(host, item, type).build('Debug'))) {
    return;
  }
  const listeners = new Set<(event: DebugEvent) => void>();
  const known = new Map<number, { address: string; line: number }>();
  const exit: { code?: number } = {};
  /* what the debugger tells before the session is known is kept until it is */
  let session: string | undefined;
  const early: DebugTold[] = [];
  const tell = (told: DebugTold): void => {
    const event = eventOf(told.event, told.body, known, exit);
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
    started = await host.service.call<DebugStarted>(item, 'debug', {});
  } catch (error) {
    off();
    host.problems.failed(item, error instanceof Error ? error.message : String(error));
    return;
  }
  session = started.session;
  const ask = <T>(command: DebugAsk, args: Record<string, unknown> = {}): Promise<T> =>
    host.service.call<T>(item, 'debugAsk', { session: started.session, command, ...args });
  /* a step the debugger answers at once and tells of no further: the program runs again until it stops */
  const going =
    (command: DebugAsk) =>
    async (thread: number): Promise<void> => {
      await ask(command, { thread });
      for (const listener of listeners) {
        listener({ type: 'resumed', thread });
      }
    };
  const connection: DebugConnection = {
    name: item.name,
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
    await connection.stop().catch(() => undefined);
    host.problems.failed(item, 'This page offers no debugging.');
  }
}
