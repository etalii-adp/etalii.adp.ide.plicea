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
import { basename, isAbsolute, join } from 'node:path';
import { readdir, realpath, stat } from 'node:fs/promises';
import { type Stats, watch as watchFolder } from 'node:fs';
import { openToRead, readBytes } from '../../../../../core/files';
import type { ToolIo } from '../../../../../core/platform/kind';
import { ignored } from '../../../../../core/log';

/* a path the program gave: absolute, and with no step up out of where it leads */
export const given = (path: string): string => {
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
      } catch (error) {
        /* gone between the listing and its look: it is not listed */ ignored('ide-io/public')(error);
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
export function declares(declared: readonly string[], command: string): boolean {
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

/* what a tool declares it reaches, as its tool.ts says */
export interface Declaring {
  readonly kind?: { readonly called: string };
  readonly named?: { readonly label: string };
  readonly io?: ToolIo;
}
export const nameOf = (tool: Declaring): string => tool.kind?.called ?? tool.named?.label ?? 'a tool';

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
  readonly path?: readonly string[] | undefined;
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
