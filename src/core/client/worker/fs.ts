/* The file system of the online version's clone (etalii.adp spec 105, research R3): lightning-fs, which keeps its files in
   the browser's IndexedDB and holds what lies where in memory, made to answer as much of `node:fs/promises` as the
   program reads (recursive `mkdir` and `rm`, `cp`, entries with their types, the `Stats` it asks), and to tell of
   every write, since a browser has no watcher of a folder. isomorphic-git and the program use the same object, so a
   write of git's is told as one of the program's is. */
import { perhaps } from '../../platform/present';
import LightningFS from '@isomorphic-git/lightning-fs';
import { gathering, idbBackend, type Gathering } from './gathered';
import { textOrder } from '../../platform/texts/order';
import { ignored } from '../../log';

/** What the program and isomorphic-git ask of a file's or a folder's state. */
export interface Stats {
  type: 'file' | 'dir' | 'symlink';
  mode: number;
  size: number;
  ino: number;
  mtimeMs: number;
  ctimeMs: number;
  mtime: Date;
  uid: number;
  gid: number;
  dev: number;
  isFile: () => boolean;
  isDirectory: () => boolean;
  isSymbolicLink: () => boolean;
}

/** An entry of a folder as `readdir(path, { withFileTypes: true })` gives it. */
export interface Entry {
  name: string;
  parentPath: string;
  isFile: () => boolean;
  isDirectory: () => boolean;
  isSymbolicLink: () => boolean;
}

/** What changed: the path, and whether it is there now. */
export type Written = (path: string, gone: boolean) => void;

type Data = string | Uint8Array;
type Encoding = 'utf8' | { encoding?: 'utf8' | null };
const textOf = (options: Encoding | null | undefined): boolean =>
  options === 'utf8' || (typeof options === 'object' && options?.encoding === 'utf8');

const parent = (path: string): string => path.slice(0, path.lastIndexOf('/')) || '/';
const join = (folder: string, name: string): string => (folder === '/' ? '' : folder) + '/' + name;
/* a path as lightning-fs keeps it: absolute, with no `.`, `..`, double or trailing slash */
export function normal(path: string): string {
  const parts: string[] = [];
  for (const part of path.replace(/\\/g, '/').split('/')) {
    if (part === '' || part === '.') {
      continue;
    }
    if (part === '..') {
      parts.pop();
    } else {
      parts.push(part);
    }
  }
  return '/' + parts.join('/');
}

const codeOf = (error: unknown): string | undefined => (error as { code?: string } | undefined)?.code;
function failed(code: string, call: string, path: string): Error {
  return Object.assign(new Error(`${code}: ${call} '${path}'`), { code, path, syscall: call });
}

function statsOf(raw: Omit<Stats, 'mtime' | 'isFile' | 'isDirectory' | 'isSymbolicLink'>): Stats {
  return {
    type: raw.type,
    mode: raw.mode,
    size: raw.size,
    ino: raw.ino,
    mtimeMs: raw.mtimeMs,
    ctimeMs: perhaps(raw.ctimeMs) ?? raw.mtimeMs,
    mtime: new Date(raw.mtimeMs),
    uid: raw.uid,
    gid: raw.gid,
    dev: raw.dev,
    isFile: () => raw.type === 'file',
    isDirectory: () => raw.type === 'dir',
    isSymbolicLink: () => raw.type === 'symlink',
  };
}

export interface BrowserFs {
  promises: {
    readFile: (path: string, options?: Encoding | null) => Promise<Data>;
    writeFile: (path: string, data: Data, options?: Encoding | null | { mode?: number }) => Promise<void>;
    appendFile: (path: string, data: string) => Promise<void>;
    unlink: (path: string) => Promise<void>;
    // oxlint-disable-next-line typescript/method-signature-style -- overloaded, which a function type cannot say as plainly
    readdir(path: string, options: { withFileTypes: true }): Promise<Entry[]>;
    // oxlint-disable-next-line typescript/method-signature-style -- the overload's second form
    readdir(path: string, options?: { withFileTypes?: false }): Promise<string[]>;
    mkdir: (path: string, options?: { recursive?: boolean; mode?: number }) => Promise<void>;
    rmdir: (path: string) => Promise<void>;
    rm: (path: string, options?: { recursive?: boolean; force?: boolean }) => Promise<void>;
    rename: (from: string, to: string) => Promise<void>;
    stat: (path: string) => Promise<Stats>;
    lstat: (path: string) => Promise<Stats>;
    readlink: (path: string) => Promise<string>;
    symlink: (target: string, path: string) => Promise<void>;
    realpath: (path: string) => Promise<string>;
    access: (path: string) => Promise<void>;
    copyFile: (from: string, to: string) => Promise<void>;
    cp: (from: string, to: string, options?: { recursive?: boolean; force?: boolean }) => Promise<void>;
    chmod: (path: string, mode: number) => Promise<void>;
    /** waits until what was written is kept in IndexedDB */
    flush: () => Promise<void>;
    /** runs something that writes many files, and keeps what it wrote in IndexedDB at once when it is over */
    gathered: <T>(run: () => Promise<T>) => Promise<T>;
  };
}

/* what gives a new file its number inside lightning-fs, which its types do not say */
interface Numbers {
  autoinc: () => number;
  activate: (superblock?: unknown) => void;
}
/* lightning-fs walks every file there is to number a new one, so a repository of n files is written in n² steps: a
   second of the start of the examples. The highest number is remembered here instead, and looked for again only once
   the files are read anew. A lightning-fs that is built otherwise is left as it is. */
async function numberedOnce(lightning: object): Promise<void> {
  /* the cache is made while it starts, and the first call waits for that same promise after this one does */
  await (lightning as { ['_initPromise']?: Promise<void> })['_initPromise'];
  const { _backend: backend } = lightning as { ['_backend']?: { ['_cache']?: Partial<Numbers> } };
  const numbers = backend?.['_cache'];
  if (!numbers?.autoinc || !numbers.activate) {
    return;
  }
  const [next, activate] = [numbers.autoinc.bind(numbers), numbers.activate.bind(numbers)];
  let last: number | undefined;
  numbers.activate = superblock => {
    last = undefined;
    activate(superblock);
  };
  numbers.autoinc = () => (last = last === undefined ? next() : last + 1);
}

/** Told when the file system starts to be worked on, and when it has been left alone for a moment. */
export type Working = (now: boolean) => void;
/* how long nothing is asked of the files before they count as left alone: after a change, longer than a change takes to
   be told (workspace/files/watch.ts settles in 100 ms); after reads alone, which tell nothing, a moment, in which what the
   program does next with what it read asks for files again */
const RESTS_AFTER = 180;
const RESTS_AFTER_READS = 30;
/* the calls that only read: every other call changes the files, or may */
const READS = new Set(['readFile', 'readdir', 'stat', 'lstat', 'readlink', 'realpath', 'access', 'exists']);

/**
 * The file system named `name` (one IndexedDB database), telling `written` of every change. `db` replaces IndexedDB
 * (the tests keep it in memory).
 */
export function browserFs(
  name: string,
  { written, db, working }: { written?: Written | undefined; db?: unknown; working?: Working | undefined } = {},
): BrowserFs {
  /* the browser's database, in the store lightning-fs names itself, with writes that can be gathered */
  const kept: Gathering | undefined = db ? undefined : gathering(idbBackend(name, `${name}_files`));
  const backend = (db ?? kept) as LightningFS.Options['db'];
  const lightning = new LightningFS(name, backend ? { db: backend } : {}).promises;
  /* a start that fails is told by the first call */
  numberedOnce(lightning).catch(ignored('worker/fs'));
  const told = (path: string, gone = false) => written?.(path, gone);
  const exists = (path: string) =>
    lightning.lstat(path).then(
      () => true,
      () => false,
    );

  const promises: BrowserFs['promises'] = {
    readFile: async (path, options) => lightning.readFile(normal(path), textOf(options) ? 'utf8' : {}),
    async writeFile(path, data, options) {
      const at = normal(path);
      const mode = typeof options === 'object' && options && 'mode' in options ? options.mode : undefined;
      await lightning.writeFile(at, data, mode === undefined ? 'utf8' : { mode });
      told(at);
    },
    async appendFile(path, data) {
      const at = normal(path);
      const before = await lightning.readFile(at, 'utf8').catch((error: unknown) => {
        if (codeOf(error) === 'ENOENT') {
          return '';
        }
        throw error;
      });
      await lightning.writeFile(at, before + data, 'utf8');
      told(at);
    },
    async unlink(path) {
      const at = normal(path);
      await lightning.unlink(at);
      told(at, true);
    },
    readdir: (async (path: string, options?: { withFileTypes?: boolean }) => {
      const at = normal(path);
      const names = (await lightning.readdir(at)).sort(textOrder);
      if (!options?.withFileTypes) {
        return names;
      }
      const entries: Entry[] = [];
      for (const name of names) {
        const type: string = (await lightning.lstat(join(at, name))).type;
        entries.push({
          name,
          parentPath: at,
          isFile: () => type === 'file',
          isDirectory: () => type === 'dir',
          isSymbolicLink: () => type === 'symlink',
        });
      }
      return entries;
    }) as BrowserFs['promises']['readdir'],
    async mkdir(path, options) {
      const at = normal(path);
      if (!options?.recursive) {
        await lightning.mkdir(at, options?.mode === undefined ? undefined : { mode: options.mode });
        told(at);
        return;
      }
      if (await exists(at)) {
        if ((await lightning.stat(at)).type !== 'dir') {
          throw failed('EEXIST', 'mkdir', at);
        }
        return;
      }
      if (at !== '/') {
        await promises.mkdir(parent(at), { recursive: true });
      }
      await lightning.mkdir(at);
      told(at);
    },
    async rmdir(path) {
      const at = normal(path);
      await lightning.rmdir(at);
      told(at, true);
    },
    async rm(path, options) {
      const at = normal(path);
      let stats: Stats;
      try {
        stats = statsOf(await lightning.lstat(at));
      } catch (error) {
        if (options?.force && codeOf(error) === 'ENOENT') {
          return;
        }
        throw error;
      }
      if (!stats.isDirectory()) {
        return promises.unlink(at);
      }
      if (!options?.recursive) {
        throw failed('EISDIR', 'rm', at);
      }
      for (const name of await lightning.readdir(at)) {
        await promises.rm(join(at, name), { recursive: true });
      }
      await promises.rmdir(at);
    },
    async rename(from, to) {
      const [a, b] = [normal(from), normal(to)];
      await lightning.rename(a, b);
      told(a, true);
      told(b);
    },
    stat: async path => statsOf(await lightning.stat(normal(path))),
    lstat: async path => statsOf(await lightning.lstat(normal(path))),
    readlink: path => lightning.readlink(normal(path)),
    async symlink(target, path) {
      const at = normal(path);
      await lightning.symlink(target, at);
      told(at);
    },
    async realpath(path) {
      let at = normal(path);
      for (let hops = 0; hops < 40; hops++) {
        const parts = at.split('/').filter(Boolean);
        let walked = '/';
        let linked = false;
        for (const [n, part] of parts.entries()) {
          const here = join(walked, part);
          const type: string = (await lightning.lstat(here)).type;
          if (type === 'symlink') {
            const target = await lightning.readlink(here);
            at = normal((target.startsWith('/') ? target : join(walked, target)) + '/' + parts.slice(n + 1).join('/'));
            linked = true;
            break;
          }
          walked = here;
        }
        if (!linked) {
          return walked;
        }
      }
      throw failed('ELOOP', 'realpath', path);
    },
    access: async path => {
      await lightning.stat(normal(path));
    },
    async copyFile(from, to) {
      const at = normal(to);
      await lightning.writeFile(at, await lightning.readFile(normal(from), {}));
      told(at);
    },
    async cp(from, to, options) {
      const [a, b] = [normal(from), normal(to)];
      const stats = statsOf(await lightning.lstat(a));
      if (!stats.isDirectory()) {
        if (options?.force === false && (await exists(b))) {
          return;
        }
        return promises.copyFile(a, b);
      }
      if (!options?.recursive) {
        throw failed('EISDIR', 'cp', a);
      }
      await promises.mkdir(b, { recursive: true });
      for (const name of await lightning.readdir(a)) {
        await promises.cp(join(a, name), join(b, name), options);
      }
    },
    async chmod(path, mode) {
      const at = normal(path);
      await lightning.chmod(at, mode);
      told(at);
    },
    async flush() {
      await kept?.settled();
      await lightning.flush();
    },
    async gathered(run) {
      if (!kept) {
        return run();
      }
      const made = await kept.gather(run);
      /* the tree as it is after it, which lightning-fs keeps a moment after a write otherwise */
      await lightning.flush();
      return made;
    },
  };
  if (!working) {
    return { promises };
  }
  /* told while anything is asked of the files, and until a moment after: what the program does on after it answered,
     as reading git's state again, is work too */
  let asked = 0;
  let rests: ReturnType<typeof setTimeout> | undefined;
  let busy = false;
  /* whether the files were changed since they were last left alone */
  let changed = false;
  const begun = (reads: boolean) => {
    asked++;
    if (!reads) {
      changed = true;
    }
    clearTimeout(rests);
    if (!busy) {
      working((busy = true));
    }
  };
  const ended = () => {
    asked--;
    if (asked) {
      return;
    }
    rests = setTimeout(
      () => {
        changed = false;
        working((busy = false));
      },
      changed ? RESTS_AFTER : RESTS_AFTER_READS,
    );
  };
  const counted = Object.fromEntries(
    Object.entries(promises).map(([call, run]) => [
      call,
      (...given: unknown[]) => {
        begun(READS.has(call));
        return (run as (...all: unknown[]) => Promise<unknown>)(...given).finally(ended);
      },
    ]),
  ) as BrowserFs['promises'];
  return { promises: counted };
}
