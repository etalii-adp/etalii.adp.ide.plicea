/* Changing the files of a project (research R10): a command that changes more than one file is first worked out as
   steps, each of which is checked against the disk, and only then carried out, in a fixed order. What was there is
   kept in a journal in the data folder of the system before a step changes it. A step that fails takes back the steps
   before it; a journal that is found unfinished, because the program stopped midway, is taken back when the project is
   opened again. The journal of a command that was carried out is what Undo takes back (FR-019, FR-022).

   A file is written beside itself and renamed over what was there, so nobody reads half a file. */
import { newShortGuid } from '../../storage/ids';
import { chmod, cp, lstat, rm, stat } from 'node:fs/promises';
import { versionOf } from './text';
import { readBytes, writeTo } from '../../files';
import { basename, dirname, join } from 'node:path';
import { besideOf } from './beside';
import { renameSoon } from './rename';

/* One change to a project's files, with paths from its root folder and / between their folders. The steps of a
   command are carried out in this order, whatever order they are given in: folders made, files and folders renamed,
   files written, files and folders removed. A step that writes or removes names its path as it is after the renames. */
export type Step =
  /* a folder that is not there yet */
  | { do: 'folder'; path: string }
  /* a file, or a folder with all it holds, under another name or in another folder */
  | { do: 'rename'; from: string; to: string }
  /* a file with these bytes; base is the version the file has now, or null for a file that is not there yet */
  | { do: 'write'; path: string; bytes: Uint8Array; base: string | null }
  /* a file, or a folder with all it holds */
  | { do: 'remove'; path: string };

export const ORDER = { folder: 0, rename: 1, write: 2, remove: 3 } as const;

/* a step as the journal keeps it: what it did, and the version it left: of the file a write wrote, and of a file that
   was renamed, which a rename leaves as it was. A folder that was renamed has none: what changes in it goes with it. */
export type Kept =
  | { do: 'folder'; path: string }
  | { do: 'rename'; from: string; to: string; left?: string | undefined }
  | { do: 'write'; path: string; base: string | null; left: string }
  | { do: 'remove'; path: string };
export interface Journal {
  label: string;
  /* the run of the program that wrote it, and its process, to tell a journal of a program that still runs from one
     that was left behind */
  run: string;
  pid: number;
  state: 'doing' | 'done';
  steps: Kept[];
}
/* a command that was carried out, as Undo and Redo need it */
export interface Done {
  label: string;
  steps: Step[];
  /* the folder of its journal */
  journal: string;
  /* every path it touched, as it was before and as it is after */
  touched: string[];
}

export const CONFLICT = 'conflict';
export const CHANGED = 'changed';
export const FAILED = 'failed';

/* this run of the program */
export const RUN = newShortGuid();

/* thrown by a test in the place of the program stopping: nothing is taken back, and the journal stays */
export class Stopped extends Error {}

export const exists = async (path: string): Promise<boolean> => !!(await lstat(path).catch(() => null));
export const versionAt = async (path: string): Promise<string | null> => {
  try {
    return versionOf(await readBytes(path));
  } catch {
    return null;
  }
};
/* a file larger than this is told from another by its size and the moment it was written, which a rename keeps */
const HASHED = 32 * 1024 * 1024;
/* what a file is told from another version of itself by, and nothing for a folder or what is not there */
export async function markOf(path: string): Promise<string | undefined> {
  const entry = await lstat(path).catch(() => null);
  if (!entry?.isFile()) {
    return undefined;
  }
  return entry.size > HASHED ? `${entry.size}@${entry.mtimeMs}` : ((await versionAt(path)) ?? undefined);
}
/* true where two names are one entry of a folder, as a name that differs only in its capitals is on some disks */
export async function sameEntry(a: string, b: string): Promise<boolean> {
  const [one, other] = await Promise.all([lstat(a).catch(() => null), lstat(b).catch(() => null)]);
  return !!one && !!other && one.ino === other.ino && one.dev === other.dev && one.ino !== 0;
}
export const parentOf = (path: string): string => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');
export const under = (path: string, folder: string): boolean => path === folder || path.startsWith(folder + '/');

let writes = 0;
/* writes a file beside itself, with the rights the file had, and renames it over what was there */
export async function writeWhole(file: string, bytes: Uint8Array): Promise<void> {
  const beside = join(dirname(file), besideOf(basename(file), ++writes));
  const mode = (await stat(file).catch(() => null))?.mode;
  try {
    await writeTo(beside, bytes, { flag: 'wx' });
    if (mode !== undefined) {
      await chmod(beside, mode & 0o777);
    }
    await renameSoon(beside, file);
  } catch (error) {
    await rm(beside, { force: true });
    throw error;
  }
}
/* moves a file or a folder, also to another disk, where it is copied whole before the first is removed */
export async function move(from: string, to: string): Promise<void> {
  try {
    await renameSoon(from, to);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EXDEV') {
      throw error;
    }
    await cp(from, to + '.copying', { recursive: true, force: true, preserveTimestamps: true });
    await renameSoon(to + '.copying', to);
    await rm(from, { recursive: true, force: true });
  }
}

/* Waits until nothing else is written to the project. */
export function running(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}
