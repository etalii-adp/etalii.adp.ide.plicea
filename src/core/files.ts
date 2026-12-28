/* Reading and writing files of the computer by a path that is put together while the program runs. Each call refuses a
   path that climbs: one with .. between its folders, which would lead out of the folder it is meant for (Peter,
   2026-12-22; Aikido's ts_generic_path_traversal). The check stands in every function itself, as Aikido's scanner sees
   it only there. What a path may lead to is the caller's: a file of a project is held in its folders by Roots
   (src/core/service/workspace/files/paths.ts), links included. */
import { readFileSync, type Stats } from 'node:fs';
import { access, lstat, open, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ignored } from './log';

/* The core reaches the file system through this module alone (ADP-BOUNDARY-008; scripts/checks-outside.mjs), so that
   one place says what is used of it. What needs no guard is handed on as Node has it. */
export { constants, existsSync, watch, appendFileSync, type FSWatcher, type Stats } from 'node:fs';
export {
  chmod,
  copyFile,
  cp,
  lstat,
  mkdir,
  mkdtemp,
  opendir,
  readdir,
  readlink,
  realpath,
  rename,
  rm,
  rmdir,
  stat,
  type FileHandle,
} from 'node:fs/promises';

const STEPS = /[\\/]/;
const climbs = (path: string): Error => new Error(`${path} climbs out of its folder with .., and is not opened.`);

/** A path in a folder, from the names below it. A name that climbs is refused here, as joining would take the .. away
    and hide it. */
export function inFolder(folder: string, ...names: string[]): string {
  const climbing = names.find(name => name.split(STEPS).includes('..'));
  if (climbing !== undefined) {
    throw climbs(climbing);
  }
  return join(folder, ...names);
}

/* Reads the bytes of a file, refusing a path that climbs out of its folder with `..`. */
export async function readBytes(path: string): Promise<Buffer> {
  if (path.split(/[\\/]/).includes('..')) {
    throw climbs(path);
  }
  return readFile(path);
}
/* Reads a text file, refusing a path that climbs out of its folder with `..`. */
export async function readText(path: string): Promise<string> {
  if (path.split(/[\\/]/).includes('..')) {
    throw climbs(path);
  }
  return readFile(path, 'utf8');
}
/* Reads the bytes of a file at once, refusing a path that climbs out of its folder with `..`. */
export function readBytesNow(path: string): Buffer {
  if (path.split(/[\\/]/).includes('..')) {
    throw climbs(path);
  }
  return readFileSync(path);
}
/* Writes a file, refusing a path that climbs out of its folder with `..`. */
export async function writeTo(
  path: string,
  data: string | Uint8Array,
  options?: { readonly mode?: number; readonly flag?: string },
): Promise<void> {
  if (path.split(/[\\/]/).includes('..')) {
    throw climbs(path);
  }
  await writeFile(path, data, options);
}
/** A file opened to be read. */
export async function openToRead(path: string): ReturnType<typeof open> {
  if (path.split(/[\\/]/).includes('..')) {
    throw climbs(path);
  }
  return open(path, 'r');
}
/** Resolves where the program may do with a file what is asked, in the constants of node:fs. */
export async function mayUse(path: string, mode: number): Promise<void> {
  if (path.split(/[\\/]/).includes('..')) {
    throw climbs(path);
  }
  await access(path, mode);
}

/* what the file system answers of a path that leads to nothing */
const NOT_THERE = new Set(['ENOENT', 'ENOTDIR']);
const letGo = ignored('files');
/* nothing for a path that leads nowhere, which is an answer; another error is written down before it is let go */
const nothingThere = (error: unknown): undefined => {
  if (!NOT_THERE.has(String((error as { code?: unknown }).code))) {
    letGo(error);
  }
  return undefined;
};
/** What the file system says of a file or a folder, or nothing where there is none. */
export function statIfThere(path: string): Promise<Stats | undefined> {
  return stat(path).catch(nothingThere);
}
/** The same of a link itself, not of what it leads to. */
export function lstatIfThere(path: string): Promise<Stats | undefined> {
  return lstat(path).catch(nothingThere);
}
