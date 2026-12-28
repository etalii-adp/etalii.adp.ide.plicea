/* The programs and the network a tool is given, as far as the person let it. */
import {
  type Declaring,
  type IoOffer,
  type Ran,
  type RunIn,
  type Started,
  type Told,
  declares,
  given,
  nameOf,
} from './public';
import { drop } from '../../../../../core/platform/drop';
import { type ChildProcess, execFile, spawn } from 'node:child_process';
import { realpath, stat } from 'node:fs/promises';
import { delimiter, isAbsolute, join, sep } from 'node:path';
import { mayUse } from '../../../../../core/files';
import { type Environment, environment } from '../../../../../core/environment';
import { constants } from 'node:fs';
import { ignored } from '../../../../../core/log';

let offer: IoOffer = { processes: true, network: true };
/* says once, as the program starts, which faces it offers */
export function offerIo(offered: IoOffer): void {
  offer = offered;
}
export const ioOffered = (): IoOffer => offer;
/* how a command is started: as it runs, and whether it takes what is written to it */
export interface StartIn extends Omit<RunIn, 'input'> {
  readonly input?: boolean;
}

/* The environment a command runs in: the program's own, with what is added to it in place of what it has, and the folders
   that come first on the PATH. The names of Windows are the same in capitals and small letters (its PATH is called Path),
   so one that is added takes the place of the one that is there however either is written. */
export function environmentOf(
  own: Environment,
  { env = {}, path = [] }: Pick<RunIn, 'env' | 'path'>,
  windows = process.platform === 'win32',
): NodeJS.ProcessEnv {
  const same = (one: string, other: string) => (windows ? one.toUpperCase() === other.toUpperCase() : one === other);
  const made: NodeJS.ProcessEnv = { ...own };
  const put = (name: string, value: string) => {
    for (const there of Object.keys(made)) {
      if (same(there, name)) {
        drop(made, there);
      }
    }
    made[name] = value;
  };
  for (const [name, value] of Object.entries(env)) {
    put(name, value);
  }
  if (path.length) {
    const now = Object.entries(made).find(([name]) => same(name, 'PATH'))?.[1];
    put('PATH', [...path, ...(now ? [now] : [])].join(windows ? ';' : ':'));
  }
  return made;
}

/* Ends a started command with every process it started in turn, as `npm run` or `node --run` starts a shell that
   starts the program: killing only the first leaves the program running and its output open. On POSIX the command
   leads a process group of its own (started detached), on Windows taskkill ends the tree. */
function stopTree(child: ChildProcess): void {
  const pid = child.pid;
  if (pid === undefined) {
    return;
  }
  if (process.platform === 'win32') {
    /* by its own path, so that no program of that name in a folder of the PATH is run in its place */
    const taskkill = `${environment().SystemRoot ?? 'C:\\Windows'}\\System32\\taskkill.exe`;
    execFile(taskkill, ['/pid', String(pid), '/T', '/F'], { windowsHide: true }, error => {
      if (error) {
        child.kill();
      }
    });
    return;
  }
  try {
    process.kill(-pid, 'SIGTERM');
  } catch {
    child.kill();
  }
}

/* what processesOf gives */
export interface ProcessesOfMade {
  start: (command: string, args: readonly string[], within: StartIn, told: Told) => Promise<Started>;
  locate: (command: string) => Promise<string | undefined>;
  run: (command: string, args: readonly string[], within: RunIn) => Promise<Ran>;
}

/* the commands a tool may run: those it declares, in a folder inside the root it names */
export function processesOf(tool: Declaring): ProcessesOfMade {
  /* the folder a command runs in, once it is held to be one the tool may run it in */
  async function allowed(command: string, args: readonly string[], within: Omit<RunIn, 'input'>): Promise<string> {
    if (!offer.processes) {
      throw new Error(`This Plicea runs no commands for its tools, so ${nameOf(tool)} cannot run ${command}.`);
    }
    if (!declares(tool.io?.commands ?? [], command)) {
      throw new Error(`${nameOf(tool)} runs ${command}, which it does not declare (io.commands in its tool.ts).`);
    }
    if (!Array.isArray(args) || args.some(arg => typeof arg !== 'string')) {
      throw new Error(`The arguments of ${command} are no list of texts.`);
    }
    const root = await realpath(given(within.root));
    const cwd = await realpath(given(within.cwd ?? within.root));
    if (cwd !== root && !cwd.startsWith(root + sep)) {
      throw new Error(`${command} would run in ${cwd}, outside ${root}.`);
    }
    return cwd;
  }
  return {
    /* Starts a command that runs on, as a program a person runs from the tool does (a window of its own, a server), and
       tells what it says line by line and how it ended. Answers once it started; refused where it cannot start, as
       where the command is not installed. Stop ends it with what it started. */
    async start(command: string, args: readonly string[], within: StartIn, told: Told): Promise<Started> {
      const cwd = await allowed(command, args, within);
      return new Promise<Started>((done, refuse) => {
        const child = spawn(command, [...args], {
          cwd,
          shell: false,
          windowsHide: true,
          env: environmentOf(environment(), within),
          stdio: [within.input ? 'pipe' : 'ignore', 'pipe', 'pipe'],
          detached: process.platform !== 'win32',
        });
        /* a last line that no end of a line follows is told as the command ends */
        const rests: Array<() => void> = [];
        const lines = (err: boolean) => {
          let rest = '';
          /* a character of more bytes may come in two parts */
          const text = new TextDecoder();
          rests.push(() => {
            rest += text.decode();
            if (rest) {
              told.out(rest, err);
            }
          });
          return (chunk: Buffer) => {
            rest += text.decode(chunk, { stream: true });
            const said = rest.split(/\r?\n/);
            rest = said.pop() ?? '';
            for (const line of said) {
              told.out(line, err);
            }
          };
        };
        const bytes = told.bytes;
        child.stdout?.on(
          'data',
          bytes
            ? (chunk: Buffer) => {
                bytes(new Uint8Array(chunk));
              }
            : lines(false),
        );
        child.stderr?.on('data', lines(true));
        /* a command that ended, or closed its input, before it read all of it says so by its exit: without this the
           error of the write ended Plicea */
        child.stdin?.on('error', () => undefined);
        child.once('error', error => {
          refuse(new Error(`${command} cannot be started: ${error.message}`));
        });
        child.once('spawn', () => {
          done({
            pid: child.pid ?? 0,
            stop: () => {
              if (child.exitCode === null) {
                stopTree(child);
              }
            },
            ...(within.input
              ? {
                  write: (data: string | Uint8Array) => {
                    if (child.exitCode === null && child.stdin?.writable) {
                      child.stdin.write(data);
                    }
                  },
                }
              : {}),
          });
        });
        child.once('close', code => {
          for (const tell of rests) {
            tell();
          }
          told.exit(typeof code === 'number' ? code : 1);
        });
      });
    },
    /* where a command the tool declares is on the PATH, as the system finds it to run it; undefined where it is not */
    async locate(command: string): Promise<string | undefined> {
      if (!offer.processes || !(tool.io?.commands ?? []).includes(command)) {
        return undefined;
      }
      const windows = process.platform === 'win32';
      for (const folder of (environment().PATH ?? '').split(delimiter).filter(isAbsolute)) {
        const at = join(folder, windows ? `${command}.exe` : command);
        try {
          await mayUse(at, constants.X_OK);
          if ((await stat(at)).isFile()) {
            return at;
          }
        } catch (error) {
          /* not in this folder */ ignored('ide-io/processes-of')(error);
        }
      }
      return undefined;
    },
    async run(command: string, args: readonly string[], within: RunIn): Promise<Ran> {
      const cwd = await allowed(command, args, within);
      return new Promise<Ran>(done => {
        const child = execFile(
          command,
          [...args],
          {
            cwd,
            shell: false,
            timeout: within.timeoutMs ?? 60_000,
            windowsHide: true,
            maxBuffer: 16 * 1024 * 1024,
            env: environmentOf(environment(), within),
          },
          (error, out, err) => {
            const code = error ? (typeof error.code === 'number' ? error.code : 1) : 0;
            done({ code, out: String(out), err: String(err || (error && !out ? error.message : '')) });
          },
        );
        if (within.input !== undefined && child.stdin) {
          /* a command that ended before it read all of it says so by its exit code */
          child.stdin.on('error', () => undefined);
          child.stdin.end(within.input);
        }
      });
    },
  };
}

/* the hosts of the loopback, as a program this computer runs listens on them */
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]']);

/* The hosts a tool may ask: those it declares, over https alone, a server on this computer over http where it declares
   loopback, as what it says goes over no network (a local SonarQube), and, where it declares configuredHosts, those of the
   addresses its own settings name that only a person or the host instance sets (configured), as the program reads
   them for the person it asks for. */
export function networkOf(
  tool: Declaring,
  configured: readonly string[] = [],
): { ask: (address: string, init?: RequestInit) => Promise<Response> } {
  const allowed = (host: string): boolean =>
    (tool.io?.hosts ?? []).includes(host) || (!!tool.io?.configuredHosts && configured.includes(host));
  return {
    async ask(address: string, init?: RequestInit): Promise<Response> {
      if (!offer.network) {
        throw new Error(`This Plicea reaches no network for its tools, so ${nameOf(tool)} cannot ask ${address}.`);
      }
      let url: URL;
      try {
        url = new URL(address);
      } catch {
        throw new Error(`${address} is no address.`);
      }
      /* a program that others reach runs no commands, and its own computer is not theirs to ask either */
      if (url.protocol === 'http:' && LOOPBACK.has(url.hostname) && tool.io?.loopback && offer.processes) {
        return fetch(url, { ...init, redirect: 'error' });
      }
      if (url.protocol !== 'https:') {
        throw new Error(`${nameOf(tool)} asks ${address}, which is not https.`);
      }
      if (!allowed(url.hostname)) {
        throw new Error(
          tool.io?.configuredHosts
            ? `${nameOf(tool)} asks ${url.hostname}, which neither its tool.ts declares nor its settings name.`
            : `${nameOf(tool)} asks ${url.hostname}, which it does not declare (io.hosts in its tool.ts).`,
        );
      }
      return fetch(url, { ...init, redirect: 'error' });
    },
  };
}

/* The programs on this computer a tool may speak with over a WebSocket: at the loopback alone, where it declares
   loopback, as the inspector of a program of Node.js it started listens there. */
export function loopbackOf(tool: Declaring): {
  connect: (
    address: string,
    told: { message: (text: string) => void; closed: () => void },
  ) => Promise<{ send: (text: string) => void; close: () => void }>;
} {
  return {
    connect(
      address: string,
      told: { message: (text: string) => void; closed: () => void },
    ): Promise<{ send: (text: string) => void; close: () => void }> {
      if (!offer.processes) {
        return Promise.reject(
          new Error(`This Plicea runs no programs for its tools, so ${nameOf(tool)} cannot reach ${address}.`),
        );
      }
      if (!tool.io?.loopback) {
        return Promise.reject(
          new Error(`${nameOf(tool)} speaks with ${address}, which it does not declare (io.loopback in its tool.ts).`),
        );
      }
      let url: URL;
      try {
        url = new URL(address);
      } catch {
        return Promise.reject(new Error(`${address} is no address.`));
      }
      if (url.protocol !== 'ws:' || !LOOPBACK.has(url.hostname)) {
        return Promise.reject(new Error(`${nameOf(tool)} speaks with ${address}, which is not on this computer.`));
      }
      return new Promise((done, refuse) => {
        const socket = new WebSocket(url);
        let open = false;
        socket.addEventListener('open', () => {
          open = true;
          done({
            send: text => {
              if (socket.readyState === WebSocket.OPEN) {
                socket.send(text);
              }
            },
            close: () => {
              socket.close();
            },
          });
        });
        socket.addEventListener('message', event => {
          told.message(typeof event.data === 'string' ? event.data : String(event.data));
        });
        socket.addEventListener('error', () => {
          if (!open) {
            refuse(new Error(`${address} cannot be reached.`));
          }
        });
        socket.addEventListener('close', () => {
          if (!open) {
            refuse(new Error(`${address} cannot be reached.`));
            return;
          }
          told.closed();
        });
      });
    },
  };
}
