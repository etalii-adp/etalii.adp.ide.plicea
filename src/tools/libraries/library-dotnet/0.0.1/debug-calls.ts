/* What the page of a .NET project asks its service to debug its program (Peter, 2026-12-20): the program, built in Debug
   by the page first, is started under netcoredbg (https://github.com/Samsung/netcoredbg, MIT), the open debugger of .NET
   that speaks the Debug Adapter Protocol, as Rider and Visual Studio start theirs. The page then sets its breakpoints,
   says it is ready, and steps, reads the call stack and the variables through debugAsk; what the debugger tells comes
   to the pages under the topic DEBUG. Files are named between the page and here by their address from the project's
   root, with forward slashes, never by a path of this computer.

   Which debugger runs is the person's: the setting debugger of the .NET Project names its program, netcoredbg on the
   PATH where it names none. The online version runs no programs. */
import { newShortGuid } from '../../../../core/platform/ids';
import type { AgentParameters } from '../../../../core/platform/service/agent';
import type { ToolCall, ToolCallIo, ToolCalls, ToolDeclaring } from '../../../../core/platform/service/tool-service';
import { DapClient } from './dap';

/** What the pages are told of a program that is debugged: what the debugger said, by the session it said it in. */
export interface DebugTold {
  readonly session: string;
  readonly event: string;
  readonly body: unknown;
}
/** A program that was started to be debugged, by the session it is told under. */
export interface DebugStarted {
  readonly session: string;
  readonly program: string;
}
export const DEBUG = 'debug';

/** What a page may ask a debugger that runs (debugAsk): the requests of the protocol it needs, with what they take. */
export const DEBUG_ASKS = [
  'setBreakpoints',
  'configurationDone',
  'threads',
  'stackTrace',
  'scopes',
  'variables',
  'evaluate',
  'continue',
  'pause',
  'next',
  'stepIn',
  'stepOut',
] as const;
export type DebugAsk = (typeof DEBUG_ASKS)[number];

/* the events of the debugger the pages are told; the modules it loads are not */
const TOLD = new Set(['stopped', 'continued', 'output', 'exited', 'terminated', 'breakpoint', 'thread']);
/* how long the debugger is given to say it is ready, and to end once asked */
const READY_MS = 60_000;
const END_MS = 3_000;

const NO_PROGRAMS =
  'Debugging needs Plicea on your own computer with the .NET SDK: the online version runs no programs.';
const NO_DEBUGGER =
  'netcoredbg cannot be found: download it from https://github.com/Samsung/netcoredbg/releases, and name its program in Settings > Tools > .NET Project > Debugger, or put it on the PATH.';

interface Session {
  readonly dap: DapClient;
  readonly root: string;
  stop: () => void;
}
const sessions = new Map<string, Session>();

/* the folder of a path, and the separator it uses */
const folderOf = (path: string): string => path.slice(0, Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')));
const separatorOf = (path: string): string => (path.includes('\\') && !path.includes('/') ? '\\' : '/');
/* a path of this computer as an address from the root, where it is under the root; undefined where it is not */
const addressIn = (root: string, path: string): string | undefined => {
  const slashed = (one: string) => one.replaceAll('\\', '/');
  const base = slashed(root).replace(/\/$/, '') + '/';
  const whole = slashed(path);
  return whole.toLowerCase().startsWith(base.toLowerCase()) ? whole.slice(base.length) : undefined;
};
/* an address from the root as a path of this computer; one that steps out of the root is refused */
const pathIn = (root: string, address: string): string => {
  const parts = address.split('/');
  if (parts.some(part => !part || part === '.' || part === '..')) {
    throw new Error(`${address} is no address of a file.`);
  }
  return [root.replace(/[\\/]$/, ''), ...parts].join(separatorOf(root));
};
/* a source the debugger names, with its address from the root beside its path */
const withAddress = (root: string, source: { path?: string } | undefined) =>
  source?.path ? { ...source, address: addressIn(root, source.path) } : source;

const args = (properties: AgentParameters['properties'], required: readonly string[] = []): AgentParameters => ({
  type: 'object',
  properties,
  required,
});
const SESSION = {
  type: 'string',
  description: 'The session the program is debugged in, as debug answered it.',
  minLength: 1,
  maxLength: 80,
} as const;

/* the program the project builds into, in Debug: the TargetPath MSBuild says */
async function targetOf(io: ToolCallIo, root: string, file: string): Promise<string> {
  let ran;
  try {
    ran = await io.run('dotnet', ['msbuild', file, '-getProperty:TargetPath', '-p:Configuration=Debug', '-nologo'], {
      root,
      cwd: folderOf(file),
      timeoutMs: 120_000,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('ENOENT')) {
      throw new Error('dotnet cannot be found: install the .NET SDK from https://dotnet.microsoft.com/download.', {
        cause: error,
      });
    }
    throw error;
  }
  const target = ran.out.trim().split(/\r?\n/).pop()?.trim() ?? '';
  if (ran.code !== 0 || !target) {
    throw new Error(`MSBuild does not say what the project builds: ${ran.err || ran.out}`);
  }
  return target;
}

/** The calls that debug the program of a project: debug starts it, debugAsk asks its debugger, debugStop ends it. */
export function debugCalls(tool: ToolDeclaring): ToolCalls {
  const debug: ToolCall<Record<string, never>, DebugStarted> = {
    title: 'Debug the program of the project',
    arguments: args({}),
    async run(_, host) {
      const { where, offered } = host;
      if (!where || !offered.processes) {
        throw new Error(NO_PROGRAMS);
      }
      const { root, file } = where;
      const io = host.io(tool);
      const program = await targetOf(io, root, file);
      const named = await host.setting('debugger');
      const command = typeof named === 'string' && named.trim() ? named.trim() : 'netcoredbg';
      const session = newShortGuid();
      const tell = (event: string, body: unknown) => host.push(DEBUG, { session, event, body } satisfies DebugTold);
      let ready!: () => void;
      const initialized = new Promise<void>(done => (ready = done));
      let write: ((data: Uint8Array) => void) | undefined;
      const dap = new DapClient(
        frame => write?.(frame),
        (event, body) => {
          if (event === 'initialized') {
            ready();
          }
          if (!TOLD.has(event)) {
            return;
          }
          const said = body as { source?: { path?: string }; breakpoint?: { source?: { path?: string } } } | undefined;
          tell(
            event,
            event === 'breakpoint' && said?.breakpoint
              ? { ...said, breakpoint: { ...said.breakpoint, source: withAddress(root, said.breakpoint.source) } }
              : event === 'output' && said
                ? { ...said, source: withAddress(root, said.source) }
                : body,
          );
        },
      );
      let started;
      try {
        started = await io.start(
          command,
          ['--interpreter=vscode'],
          { root, cwd: folderOf(file), input: true },
          {
            bytes: chunk => dap.heard(chunk),
            out: (line, err) => tell('output', { category: err ? 'stderr' : 'console', output: `${line}\n` }),
            exit: () => {
              dap.ended('The debugger ended.');
              if (sessions.delete(session)) {
                tell('terminated', {});
              }
            },
          },
        );
      } catch (error) {
        if (error instanceof Error && /ENOENT|cannot be started/.test(error.message)) {
          throw new Error(NO_DEBUGGER, { cause: error });
        }
        throw error;
      }
      write = data => started.write?.(data);
      sessions.set(session, { dap, root, stop: () => started.stop() });
      await dap.ask('initialize', {
        clientID: 'plicea',
        clientName: 'Plicea',
        adapterID: 'coreclr',
        linesStartAt1: true,
        columnsStartAt1: true,
        pathFormat: 'path',
      });
      /* the debugger answers the launch once it was told it is ready; what fails then is told as the session's end */
      dap
        .ask('launch', {
          name: 'Plicea',
          type: 'coreclr',
          request: 'launch',
          program,
          args: [],
          cwd: folderOf(file),
          stopAtEntry: false,
          console: 'internalConsole',
        })
        .catch((error: unknown) => {
          tell('output', { category: 'stderr', output: `${error instanceof Error ? error.message : String(error)}\n` });
          sessions.get(session)?.stop();
        });
      const late = setTimeout(() => sessions.get(session)?.stop(), READY_MS);
      await initialized;
      clearTimeout(late);
      return { session, program };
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
        session: SESSION,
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
        lines: {
          type: 'array',
          description: 'The lines of the file the breakpoints are on, from 1.',
          items: { type: 'integer', minimum: 1 },
          maxItems: 1000,
        },
        expression: { type: 'string', description: 'What is evaluated.', minLength: 1, maxLength: 2000 },
      },
      ['session', 'command'],
    ),
    async run({ session, command, thread, frame, reference, address, lines, expression }) {
      const one = sessions.get(session);
      if (!one) {
        throw new Error('That program is no longer debugged.');
      }
      const { dap, root } = one;
      switch (command) {
        case 'setBreakpoints': {
          if (!address) {
            throw new Error('Breakpoints are set in a file, by its address.');
          }
          const answer = await dap.ask<{ breakpoints?: Array<{ source?: { path?: string } }> }>('setBreakpoints', {
            source: { path: pathIn(root, address) },
            breakpoints: (lines ?? []).map(line => ({ line })),
          });
          return {
            breakpoints: (answer.breakpoints ?? []).map(point => ({
              ...point,
              source: withAddress(root, point.source),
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
            stackFrames: (answer.stackFrames ?? []).map(one => ({ ...one, source: withAddress(root, one.source) })),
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
        default:
          return dap.ask(command, { threadId: thread ?? 0 });
      }
    },
  };
  const debugStop: ToolCall<{ session: string }, { stopped: boolean }> = {
    title: 'Stop debugging a program',
    arguments: args({ session: SESSION }, ['session']),
    async run({ session }) {
      const one = sessions.get(session);
      if (!one) {
        return { stopped: false };
      }
      await Promise.race([
        one.dap.ask('disconnect', { terminateDebuggee: true }).catch(() => undefined),
        new Promise(done => setTimeout(done, END_MS)),
      ]);
      one.stop();
      return { stopped: true };
    },
  };
  return { debug, debugAsk, debugStop };
}
