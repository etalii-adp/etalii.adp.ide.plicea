/* The IDE's input and output (etalii.adp spec 116, FR-005, FR-006): what a tool's backend
   may do beyond its project's documents on the computer the program runs on. No other tool imports node:fs,
   node:child_process or the network (scripts/checks.mjs); it asks here.

   - files: reads, by an absolute path the program gave it (a project's folder, its repository), and nothing writes.
   - processes: runs a command the tool declares (ToolShared.io.commands), with its arguments as a list and no shell, in
     a folder inside the root it names.
   - network: asks a host the tool declares (ToolShared.io.hosts), over https alone, and a server on this computer over
     http where the tool declares the loopback.
   - loopback: speaks over a WebSocket with a program on this computer, at the loopback alone, for a tool that declares
     it (ToolShared.io.loopback), as a debugger speaks with the inspector of a program it started.

   Which faces a program offers is said once when it starts (offerIo): a program on a person's own computer offers
   them all, a deployment that others reach runs no processes unless ADP_TOOL_PROCESSES says so, and the online
   version, whose service runs in the page, loads none of this. */
import { type ChildProcess, execFile, spawn } from 'node:child_process';
import { constants, watch as watchFolder } from 'node:fs';
import type { Stats } from 'node:fs';
import { readdir, realpath, stat } from 'node:fs/promises';
import { basename, delimiter, isAbsolute, join, sep } from 'node:path';
import { mayUse, openToRead, readBytes } from '../../../../../core/files';
import type { ToolIo } from '../../../../../core/platform/kind';
import { drop } from '../../../../../core/platform/drop';

/* a path the program gave: absolute, and with no step up out of where it leads */
const given = (path: string): string => {
  if (!isAbsolute(path) || path.split(/[\\/]/).includes('..')) {
    throw new Error(`${path} is no path the program gave: a tool reads files by the absolute paths it is given`);
  }
  return path;
};

export const files = {
  /* what the path is, with every link followed */
  real: (path: string): Promise<string> => realpath(given(path)),
  /* whether it is there, and what it is */
  about: (path: string): Promise<Stats> => stat(given(path)),
  /* what it holds */
  read: (path: string): Promise<Buffer> => readBytes(given(path)),
  /* what it holds from a byte on, as a file that grows is read from where it was read last, or so many bytes of it as
     length says, as the start and the end of a large file (etalii.adp spec 119) */
  async readFrom(path: string, at: number, length?: number): Promise<Buffer> {
    const file = await openToRead(given(path));
    try {
      const { size } = await file.stat();
      if (at >= size) {
        return Buffer.alloc(0);
      }
      const bytes = Buffer.alloc(Math.min(size - at, length ?? Infinity));
      await file.read(bytes, 0, bytes.length, at);
      return bytes;
    } finally {
      await file.close();
    }
  },
  /* what a folder holds, each with whether it is a folder, its size and when it last changed */
  async list(path: string): Promise<Listed[]> {
    const folder = given(path);
    const entries = await readdir(folder, { withFileTypes: true });
    const listed: Listed[] = [];
    for (const entry of entries) {
      if (!entry.isFile() && !entry.isDirectory()) {
        continue;
      }
      try {
        const about = await stat(join(folder, entry.name));
        listed.push({ name: entry.name, folder: entry.isDirectory(), size: about.size, changed: about.mtimeMs });
      } catch {
        /* gone between the listing and its look: it is not listed */
      }
    }
    return listed;
  },
  /* Tells what changed in a folder, by the names of what changed, at most once in a quarter of a second, until it is
     let go. A folder that cannot be watched is told nothing. */
  watch(path: string, changed: (names: string[]) => void): () => void {
    const folder = given(path);
    const names = new Set<string>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let watcher: ReturnType<typeof watchFolder> | undefined;
    try {
      watcher = watchFolder(folder, { persistent: false }, (_event, name) => {
        if (name) {
          names.add(String(name));
        }
        timer ??= setTimeout(() => {
          timer = undefined;
          const told = [...names];
          names.clear();
          changed(told);
        }, WATCH_MS);
      });
      watcher.on('error', () => watcher?.close());
    } catch {
      watcher = undefined;
    }
    return () => {
      if (timer) {
        clearTimeout(timer);
      }
      watcher?.close();
    };
  },
};

/* what a folder holds, as files.list tells it */
export interface Listed {
  readonly name: string;
  readonly folder: boolean;
  readonly size: number;
  readonly changed: number;
}
/* how long changes of a folder are gathered before they are told */
const WATCH_MS = 250;

/* Whether a command a tool runs is one it declares: by its name, or by a path to the program of that name, as a person
   names where Claude Code is (etalii.adp spec 119, research R4); on Windows with the ending of a program. */
function declares(declared: readonly string[], command: string): boolean {
  if (declared.includes(command)) {
    return true;
  }
  if (!isAbsolute(command)) {
    return false;
  }
  const name = basename(command).replace(/\.(exe|cmd)$/i, '');
  return declared.includes(name);
}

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
  readonly named?: { readonly label: string };
  readonly io?: ToolIo;
}
const nameOf = (tool: Declaring): string => tool.kind?.called ?? tool.named?.label ?? 'a tool';

/* what a command answered */
export interface Ran {
  readonly code: number;
  readonly out: string;
  readonly err: string;
}
/* how a command runs: in a folder inside the root, with what its environment has beside the program's own and the folders
   that come first on its PATH, for at most a while; input is what it reads, to its end, as the source a compiler is
   handed */
export interface RunIn {
  readonly root: string;
  readonly cwd?: string;
  readonly env?: Readonly<Record<string, string>>;
  readonly path?: readonly string[];
  readonly timeoutMs?: number;
  readonly input?: string;
}

/* what a command that was started says while it runs, line by line, and how it ended; with bytes, what it writes to
   its output is told as it comes instead, as a program that speaks a protocol of its own writes it (what it writes to
   its errors is still told line by line) */
export interface Told {
  out: (line: string, err: boolean) => void;
  exit: (code: number) => void;
  bytes?: (chunk: Uint8Array) => void;
}
/* a command that was started and runs on: its process, stopping it, and, where it takes input, writing to it */
export interface Started {
  readonly pid: number;
  stop: () => void;
  write?: (data: string | Uint8Array) => void;
}
/* how a command is started: as it runs, and whether it takes what is written to it */
export interface StartIn extends Omit<RunIn, 'input'> {
  readonly input?: boolean;
}

/* The environment a command runs in: the program's own, with what is added to it in place of what it has, and the folders
   that come first on the PATH. The names of Windows are the same in capitals and small letters (its PATH is called Path),
   so one that is added takes the place of the one that is there however either is written. */
export function environmentOf(
  own: NodeJS.ProcessEnv,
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
    const taskkill = `${process.env.SystemRoot ?? 'C:\\Windows'}\\System32\\taskkill.exe`;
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
          env: environmentOf(process.env, within),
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
        child.stdout?.on('data', bytes ? (chunk: Buffer) => bytes(new Uint8Array(chunk)) : lines(false));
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
      for (const folder of (process.env.PATH ?? '').split(delimiter).filter(isAbsolute)) {
        const at = join(folder, windows ? `${command}.exe` : command);
        try {
          await mayUse(at, constants.X_OK);
          if ((await stat(at)).isFile()) {
            return at;
          }
        } catch {
          /* not in this folder */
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
            env: environmentOf(process.env, within),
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
            close: () => socket.close(),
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
