/* How the Python tools debug a program of a project (Peter, 2026-12-21: "all specifics should come from the tool"): it is
   started under debugpy (https://github.com/microsoft/debugpy, MIT), the debugger of Visual Studio Code for Python, which
   speaks the Debug Adapter Protocol over what it reads and writes. The sessions, the calls the page debugs with and
   those the agent debugs with are ide-debug's; what is said here is which debugger runs, how it is started and how the
   program is launched under it. debugpy is installed into the .venv of the project where it is not there
   (environment.ts, having). */
import type { ToolDeclaring, ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import {
  DapClient,
  type DebugLauncher,
  type Debugger,
  type DebugTelling,
} from '../../../../ide/ide-debug/0.0.1/public';
import { programArguments, programIn, type GivenProgram } from '../programs';
import { PYTHON_DEBUGS } from './debugs';
import { having, pythonFor } from '../environment';
import { folderOf, joined } from '../paths';
import { launchOfProgram } from '../targets';
import { knownAs } from '../../../../../core/platform/fields';

/* the events of the debugger the session is told; the modules it loads and what it counts are not */
const TOLD = new Set(['stopped', 'continued', 'output', 'exited', 'terminated', 'breakpoint', 'thread']);
/* how long the debugger is given to say it is ready */
const READY_MS = 60_000;

const errorSaid = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/* starts debugpy for a program, and answers once it said it is ready for the breakpoints */
async function debugpy(
  tool: ToolDeclaring,
  given: GivenProgram,
  host: ToolServiceHost,
  telling: DebugTelling,
): Promise<{ debugger: Debugger; program: string }> {
  const { where, offered } = host;
  if (!where || !offered.processes) {
    throw new Error('Debugging needs Plicea on your own computer with Python: the online version runs no programs.');
  }
  const { root } = where;
  const { held, program } = await programIn(host.io(tool), folderOf(where.file), given);
  const python = await having(host, tool, await pythonFor(host, tool, root, held.folder), root, 'debugpy');
  if (python.said) {
    telling.told('output', { category: 'console', output: `${python.said.trim()}\n` });
  }
  let ready!: () => void;
  const initialized = new Promise<void>(done => (ready = done));
  let write: ((data: Uint8Array) => void) | undefined;
  const dap = new DapClient(
    frame => write?.(frame),
    (event, body) => {
      if (event === 'initialized') {
        ready();
      }
      /* what debugpy counts of its own use is written as output of the category telemetry */
      if (TOLD.has(event) && (body as { category?: unknown } | undefined)?.category !== 'telemetry') {
        telling.told(event, body);
      }
    },
  );
  const started = await python.io.start(
    python.command,
    ['-m', 'debugpy.adapter'],
    { root, cwd: held.folder, input: true, ...python.within },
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
        ready();
      },
    },
  );
  write = data => started.write?.(data);
  const stop = () => {
    started.stop();
  };
  await dap.ask('initialize', {
    clientID: 'plicea',
    clientName: 'Plicea',
    adapterID: 'python',
    linesStartAt1: true,
    columnsStartAt1: true,
    pathFormat: 'path',
  });
  /* the debugger answers the launch once it was told it is ready; what fails then is told as the session's end */
  dap
    .ask('launch', {
      name: 'Plicea',
      type: 'python',
      request: 'launch',
      python: [python.command],
      ...launchOfProgram(program, path => joined(held.folder, path)),
      args: given.arguments ?? [],
      cwd: held.folder,
      env: python.within.env ?? {},
      console: 'internalConsole',
      redirectOutput: true,
      justMyCode: true,
      subProcess: false,
    })
    .catch((error: unknown) => {
      telling.told('output', { category: 'stderr', output: `${errorSaid(error)}\n` });
      stop();
    });
  const late = setTimeout(stop, READY_MS);
  await initialized;
  clearTimeout(late);
  return { debugger: { ask: (command, words) => dap.ask(command, words), stop }, program: program.name };
}

/** How a program of a Python project is debugged: under debugpy. */
export const pythonLauncher = (tool: ToolDeclaring, solution: boolean): DebugLauncher => ({
  what: solution ? 'a program of the Python solution' : 'a program of the Python project',
  takes: [...PYTHON_DEBUGS],
  arguments: programArguments(solution),
  start: (given, host, telling) => debugpy(tool, knownAs(given), host, telling),
});
