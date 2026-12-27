/* How the .NET tools debug the program of a project (Peter, 2026-12-20; 2026-12-21: "all specifics should come from the
   tool"): the program, built in Debug first, is started under netcoredbg (https://github.com/Samsung/netcoredbg, MIT),
   the open debugger of .NET that speaks the Debug Adapter Protocol, as Rider and Visual Studio start theirs. The
   sessions, the calls the page debugs with and those the agent debugs with are ide-debug's; what is said here is
   which debugger runs, how it is started and how the program is launched under it.

   Which debugger runs is the person's: the setting debugger of the .NET Project names its program or the folder it is
   in, netcoredbg on the PATH where it names none. The online version runs no programs. */
import type { AgentSchema } from '../../../../core/platform/service/agent';
import type { ToolCalls } from '../../../../core/platform/service/tool-call';
import type { ToolDeclaring, ToolServiceHost } from '../../../../core/platform/service/tool-service';
import { programNamed } from '../../../../core/platform/programs';
import { DEBUGGER_RELEASES } from './debug-install';
import { sdkOf, type Sdk } from './settings';
import { DapClient } from '../../../ide/ide-debug/0.0.1/public';
import { debugCalls, type DebugLauncher, type DebugTelling } from '../../../ide/ide-debug/0.0.1/public';

/** What is debugged of an item: the item's own project, or, where project says how it is asked, one of a solution. */
export interface DebuggedOf {
  /** the project file, and the folder everything runs in, for what was asked */
  readonly target: (host: ToolServiceHost, project: unknown) => { readonly root: string; readonly file: string };
  /** builds it in Debug for the agent, answering what failed; the page builds it itself */
  readonly build: (host: ToolServiceHost, project: unknown) => Promise<string | undefined>;
  readonly project?: AgentSchema & { readonly description: string };
  /** the tool whose setting debugger names netcoredbg, where it is not the one that asks */
  readonly debuggerOf?: string;
}

/* the events of the debugger the session is told; the modules it loads are not */
const TOLD = new Set(['stopped', 'continued', 'output', 'exited', 'terminated', 'breakpoint', 'thread']);
/* how long the debugger is given to say it is ready */
const READY_MS = 60_000;

const NO_DEBUGGER = `netcoredbg cannot be found: choose Download and install in Settings > Tools > .NET Project > Debugger, or get it from ${DEBUGGER_RELEASES} and name its program or its folder there, or put it on the PATH.`;

/* the folder of a path */
const folderOf = (path: string): string => path.slice(0, Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')));

/* the program the project builds into, in Debug: the TargetPath MSBuild says */
async function targetOf({ io, command, within }: Sdk, root: string, file: string): Promise<string> {
  let ran;
  try {
    ran = await io.run(command, ['msbuild', file, '-getProperty:TargetPath', '-p:Configuration=Debug', '-nologo'], {
      ...within,
      root,
      cwd: folderOf(file),
      timeoutMs: 120_000,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('ENOENT')) {
      throw new Error(
        'dotnet cannot be found: install the .NET SDK from https://dotnet.microsoft.com/download, or name where it is in Settings > Tools > .NET.',
        {
          cause: error,
        },
      );
    }
    throw error;
  }
  const target = ran.out.trim().split(/\r?\n/).pop()?.trim() ?? '';
  if (ran.code !== 0 || !target) {
    throw new Error(`MSBuild does not say what the project builds: ${ran.err || ran.out}`);
  }
  return target;
}

/* starts netcoredbg for the program of a project, and answers once it said it is ready for the breakpoints */
async function netcoredbg(
  tool: ToolDeclaring,
  host: ToolServiceHost,
  telling: DebugTelling,
  { target, debuggerOf }: DebuggedOf,
  project: unknown,
): Promise<{ debugger: { ask: DapClient['ask']; stop: () => void }; program: string }> {
  if (!host.where) {
    throw new Error('Debugging needs Plicea on your own computer with the .NET SDK.');
  }
  const { root, file } = target(host, project);
  const io = host.io(tool);
  const sdk = await sdkOf(host, tool);
  const program = await targetOf(sdk, root, file);
  const setting = await (debuggerOf ? host.settingOf(debuggerOf, 'debugger') : host.setting('debugger'));
  /* the program the setting names, or the folder it is in, as the settings of dotnet itself name theirs */
  const { command, path } = await programNamed(io, setting, 'netcoredbg');
  let ready!: () => void;
  const initialized = new Promise<void>(done => (ready = done));
  let write: ((data: Uint8Array) => void) | undefined;
  const dap = new DapClient(
    frame => write?.(frame),
    (event, body) => {
      if (event === 'initialized') {
        ready();
      }
      if (TOLD.has(event)) {
        telling.told(event, body);
      }
    },
  );
  let started;
  try {
    started = await io.start(
      command,
      ['--interpreter=vscode'],
      /* the debugger starts the program with the dotnet it finds on its PATH */
      { root, cwd: folderOf(file), input: true, ...sdk.within, path: [...(sdk.within.path ?? []), ...path] },
      {
        bytes: chunk => {
          dap.heard(chunk);
        },
        out: (line, err) => {
          telling.told('output', { category: err ? 'stderr' : 'console', output: `${line}\n` });
        },
        exit: () => {
          dap.ended('The debugger ended.');
          telling.ended();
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
  const stop = () => {
    started.stop();
  };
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
      telling.told('output', {
        category: 'stderr',
        output: `${error instanceof Error ? error.message : String(error)}\n`,
      });
      stop();
    });
  const late = setTimeout(stop, READY_MS);
  await initialized;
  clearTimeout(late);
  return { debugger: { ask: (command, args) => dap.ask(command, args), stop }, program };
}

/** How the program of a .NET project is debugged: built in Debug, and started under netcoredbg. */
export function netcoredbgLauncher(tool: ToolDeclaring, of: DebuggedOf): DebugLauncher {
  return {
    what: of.project ? 'the program of a project of the .NET solution' : 'the program of the .NET project',
    ...(of.project
      ? {
          arguments: { project: of.project },
          required: ['project'],
          example: { project: 'src/Atlas.Grid.Desktop/Atlas.Grid.Desktop.csproj' },
        }
      : {}),
    takes: ['.cs'],
    prepare: ({ project }, host) => of.build(host, project),
    start: ({ project }, host, telling) => netcoredbg(tool, host, telling, of, project),
  };
}

/** The calls that debug the program of a project, the page's and the agent's (ide-debug). */
export const dotnetDebugCalls = (tool: ToolDeclaring, of: DebuggedOf): ToolCalls =>
  debugCalls(tool, netcoredbgLauncher(tool, of));
