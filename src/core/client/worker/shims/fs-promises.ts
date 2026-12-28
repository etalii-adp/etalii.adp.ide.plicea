/* `node:fs/promises` in the worker of the online version (etalii.adp spec 105, research R2): the browser's file system of
   src/core/client/worker/fs.ts, with a file's bytes as a Buffer where Node gives one, and the handles the program opens. */
import { Buffer } from 'buffer';
import type { Entry, Stats } from '../fs';
import { current } from './current';

type Options = string | { encoding?: string | null; flag?: string };
const encodingOf = (options: Options | null | undefined): string | undefined =>
  typeof options === 'string' ? options : (options?.encoding ?? undefined);

export const constants = { F_OK: 0, R_OK: 4, W_OK: 2, X_OK: 1, COPYFILE_EXCL: 1 };

/* Reads a file of the online version's file system, as text or as bytes, as node:fs/promises does. */
export async function readFile(path: string, options?: Options | null): Promise<string | Buffer> {
  const encoding = encodingOf(options);
  if (encoding) {
    const text = await current().promises.readFile(path, 'utf8');
    return encoding === 'utf8' || encoding === 'utf-8'
      ? (text as string)
      : Buffer.from(text as string, 'utf8').toString(encoding as BufferEncoding);
  }
  return Buffer.from((await current().promises.readFile(path)) as Uint8Array);
}
/* Writes a file of the online version's file system, as node:fs/promises does. */
export async function writeFile(
  path: string,
  data: string | Uint8Array,
  options?: Options | null | { mode?: number },
): Promise<void> {
  const encoding = encodingOf(options as Options | null | undefined);
  const bytes =
    typeof data === 'string' && encoding && encoding !== 'utf8' && encoding !== 'utf-8'
      ? Buffer.from(data, encoding as BufferEncoding)
      : data;
  const mode = typeof options === 'object' && options && 'mode' in options ? options.mode : undefined;
  await current().promises.writeFile(path, bytes, mode === undefined ? undefined : { mode });
}
export const appendFile = (path: string, data: string): Promise<void> => current().promises.appendFile(path, data);
export const unlink = (path: string): Promise<void> => current().promises.unlink(path);
/* The names or the entries of a folder of the online version's file system, as node:fs/promises does. */
export function readdir(path: string, options: { withFileTypes: true; recursive?: boolean }): Promise<Entry[]>;
export function readdir(
  path: string,
  options?: { withFileTypes?: false; recursive?: boolean } | string,
): Promise<string[]>;
export async function readdir(
  path: string,
  options?: { withFileTypes?: boolean; recursive?: boolean } | string,
): Promise<string[] | Entry[]> {
  const typed = typeof options === 'object' && !!options.withFileTypes;
  const recursive = typeof options === 'object' && !!options.recursive;
  if (!recursive) {
    return typed ? current().promises.readdir(path, { withFileTypes: true }) : current().promises.readdir(path);
  }
  /* every entry below the folder, as Node gives them with `recursive`: an entry's name is its own, its parentPath the
     folder it is in, and a name without types is its path from the folder */
  const all: Entry[] = [];
  const walk = async (folder: string): Promise<void> => {
    for (const entry of await current().promises.readdir(folder, { withFileTypes: true })) {
      all.push(entry);
      if (entry.isDirectory()) {
        await walk(`${entry.parentPath}/${entry.name}`);
      }
    }
  };
  await walk(path.replace(/(?<!\/)\/+$/, '') || '/');
  if (typed) {
    return all;
  }
  const from = (path.replace(/(?<!\/)\/+$/, '') || '/').length + 1;
  return all.map(entry => `${entry.parentPath}/${entry.name}`.slice(from));
}
/* Makes a folder of the online version's file system, as node:fs/promises does. */
export async function mkdir(
  path: string,
  options?: { recursive?: boolean; mode?: number },
): Promise<string | undefined> {
  await current().promises.mkdir(path, options);
  return options?.recursive ? path : undefined;
}
export const rmdir = (path: string): Promise<void> => current().promises.rmdir(path);
export const rm = (path: string, options?: { recursive?: boolean; force?: boolean }): Promise<void> =>
  current().promises.rm(path, options);
export const rename = (from: string, to: string): Promise<void> => current().promises.rename(from, to);
export const stat = (path: string): Promise<Stats> => current().promises.stat(path);
export const lstat = (path: string): Promise<Stats> => current().promises.lstat(path);
export const readlink = (path: string): Promise<string> => current().promises.readlink(path);
export const symlink = (target: string, path: string): Promise<void> => current().promises.symlink(target, path);
export const realpath = (path: string): Promise<string> => current().promises.realpath(path);
export const access = (path: string, _mode?: number): Promise<void> => current().promises.access(path);
export const copyFile = (from: string, to: string): Promise<void> => current().promises.copyFile(from, to);
export const cp = (from: string, to: string, options?: { recursive?: boolean; force?: boolean }): Promise<void> =>
  current().promises.cp(from, to, options);
export const chmod = (path: string, mode: number): Promise<void> => current().promises.chmod(path, mode);
/* Makes a folder with a new name that starts with prefix, as node:fs/promises does. */
export async function mkdtemp(prefix: string): Promise<string> {
  const path = prefix + Math.random().toString(36).slice(2, 8);
  await current().promises.mkdir(path, { recursive: true });
  return path;
}

/* a file opened to be read: the whole of it is read at once, since the browser's file system has no handles */
export interface FileHandle {
  stat: () => Promise<Stats>;
  read: (
    bytes: Uint8Array,
    offset: number,
    length: number,
    position: number,
  ) => Promise<{ bytesRead: number; buffer: Uint8Array }>;
  readFile: (options?: Options | null) => Promise<string | Buffer>;
  close: () => Promise<void>;
}
/* Opens a file of the online version's file system to be read, as node:fs/promises does. */
export async function open(path: string, _flags = 'r'): Promise<FileHandle> {
  await current().promises.stat(path);
  let bytes: Uint8Array | undefined;
  const whole = async () => (bytes ??= (await current().promises.readFile(path)) as Uint8Array);
  return {
    stat: () => current().promises.stat(path),
    async read(into, offset, length, position) {
      const from = await whole();
      const part = from.subarray(position, Math.min(from.length, position + length));
      into.set(part, offset);
      return { bytesRead: part.length, buffer: into };
    },
    readFile: options => readFile(path, options),
    close: () => Promise.resolve(),
  };
}

/* a folder's entries, one after the other */
export async function opendir(path: string): Promise<AsyncIterable<Entry> & { close: () => Promise<void> }> {
  const entries = await current().promises.readdir(path, { withFileTypes: true });
  return {
    [Symbol.asyncIterator]: () => {
      const each = entries.values();
      return { next: () => Promise.resolve(each.next()) };
    },
    close: () => Promise.resolve(),
  };
}

// oxlint-disable-next-line import/no-default-export -- a module of Node is imported as one thing too
export default {
  constants,
  readFile,
  writeFile,
  appendFile,
  unlink,
  readdir,
  mkdir,
  rmdir,
  rm,
  rename,
  stat,
  lstat,
  readlink,
  symlink,
  realpath,
  access,
  copyFile,
  cp,
  chmod,
  mkdtemp,
  open,
  opendir,
};
