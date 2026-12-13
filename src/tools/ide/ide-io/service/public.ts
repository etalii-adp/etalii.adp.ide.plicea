/* The IDE's input and output (etalii.adp spec 116, FR-005, FR-006): what a tool's backend
   may do beyond its project's documents on the computer the program runs on. No other tool imports node:fs,
   node:child_process or the network (scripts/checks.mjs); it asks here.

   - files: reads, by an absolute path the program gave it (a project's folder, its repository), and nothing writes.
   - processes: runs a command the tool declares (ToolShared.io.commands), with its arguments as a list and no shell, in
     a folder inside the root it names.
   - network: asks a host the tool declares (ToolShared.io.hosts), over https alone.

   Which faces a program offers is said once when it starts (offerIo): a program on a person's own computer offers
   them all, a deployment that others reach runs no processes unless ADP_TOOL_PROCESSES says so, and the online
   version, whose service runs in the page, loads none of this. */
import { execFile } from 'node:child_process';
import { readFile, realpath, stat } from 'node:fs/promises';
import { isAbsolute, sep } from 'node:path';
import type { ToolIo } from '../../../kind';

/* a path the program gave: absolute, and with no step up out of where it leads */
const given = (path: string): string => {
  if (!isAbsolute(path) || path.split(/[\\/]/).includes('..'))
    throw new Error(`${path} is no path the program gave: a tool reads files by the absolute paths it is given`);
  return path;
};

export const files = {
  /* what the path is, with every link followed */
  real: (path: string): Promise<string> => realpath(given(path)),
  /* whether it is there, and what it is */
  about: (path: string) => stat(given(path)),
  /* what it holds */
  read: (path: string): Promise<Buffer> => readFile(given(path)),
};

/* which faces the program offers its tools; all of them until it says otherwise */
export interface IoOffer {
  readonly processes: boolean;
  readonly network: boolean;
}
let offer: IoOffer = { processes: true, network: true };
/* says once, as the program starts, which faces it offers */
export function offerIo(offered: IoOffer): void {
  offer = offered;
}
export const ioOffered = (): IoOffer => offer;

/* what a tool declares it reaches, as its tool.ts says */
interface Declaring {
  readonly kind?: { readonly called: string };
  readonly io?: ToolIo;
}
const nameOf = (tool: Declaring): string => tool.kind?.called ?? 'a tool';

/* what a command answered */
export interface Ran {
  readonly code: number;
  readonly out: string;
  readonly err: string;
}
/* how a command runs: in a folder inside the root, for at most a while */
export interface RunIn {
  readonly root: string;
  readonly cwd?: string;
  readonly timeoutMs?: number;
}

/* the commands a tool may run: those it declares, in a folder inside the root it names */
export function processesOf(tool: Declaring) {
  return {
    async run(command: string, args: readonly string[], within: RunIn): Promise<Ran> {
      if (!offer.processes)
        throw new Error(`This Plicea runs no commands for its tools, so ${nameOf(tool)} cannot run ${command}.`);
      if (!(tool.io?.commands ?? []).includes(command))
        throw new Error(`${nameOf(tool)} runs ${command}, which it does not declare (io.commands in its tool.ts).`);
      if (!Array.isArray(args) || args.some(arg => typeof arg !== 'string'))
        throw new Error(`The arguments of ${command} are no list of texts.`);
      const root = await realpath(given(within.root));
      const cwd = await realpath(given(within.cwd ?? within.root));
      if (cwd !== root && !cwd.startsWith(root + sep))
        throw new Error(`${command} would run in ${cwd}, outside ${root}.`);
      return new Promise<Ran>(done => {
        execFile(
          command,
          [...args],
          { cwd, shell: false, timeout: within.timeoutMs ?? 60_000, windowsHide: true, maxBuffer: 16 * 1024 * 1024 },
          (error, out, err) => {
            const code = error ? (typeof error.code === 'number' ? error.code : 1) : 0;
            done({ code, out: String(out), err: String(err || (error && !out ? error.message : '')) });
          },
        );
      });
    },
  };
}

/* the hosts a tool may ask: those it declares, over https alone */
export function networkOf(tool: Declaring) {
  return {
    async ask(address: string, init?: RequestInit): Promise<Response> {
      if (!offer.network)
        throw new Error(`This Plicea reaches no network for its tools, so ${nameOf(tool)} cannot ask ${address}.`);
      let url: URL;
      try {
        url = new URL(address);
      } catch {
        throw new Error(`${address} is no address.`);
      }
      if (url.protocol !== 'https:') throw new Error(`${nameOf(tool)} asks ${address}, which is not https.`);
      if (!(tool.io?.hosts ?? []).includes(url.hostname))
        throw new Error(`${nameOf(tool)} asks ${url.hostname}, which it does not declare (io.hosts in its tool.ts).`);
      return fetch(url, { ...init, redirect: 'error' });
    },
  };
}
