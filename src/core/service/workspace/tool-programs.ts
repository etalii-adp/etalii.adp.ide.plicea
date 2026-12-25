/* The programs a tool fetched for a person (ToolFetchable, etalii.adp spec 126, contracts/installable.md): kept in a
   folder of the program's own data, `<data>/tools/<tool>/programs`, each in a folder of its own there. A tool hands
   the files of a program it downloaded and unpacked; they are written to a name nobody reads and given the folder's
   name last, so that a program is there whole or not at all. Nothing is written outside the folder, whatever a file
   is called, and nothing of it is a link. */
import { chmod, mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, sep } from 'node:path';
import type { ToolFetchedFile } from '../../platform/service/tool-service';

/* a folder of the programs, and a part of a path inside one: plain names */
const PLAIN = /^[A-Za-z0-9][A-Za-z0-9._+-]*$/;
const partRefused = (part: string): boolean => !part || part === '.' || part === '..' || /[\\:\0]/.test(part);

/** Why a file cannot be a file of a fetched program, by its path; undefined where it can. */
export function fetchedRefused(path: string): string | undefined {
  if (path.length > 1000 || path.startsWith('/') || path.split('/').some(partRefused)) {
    return `${JSON.stringify(path)} is no path inside the folder of a program.`;
  }
  return undefined;
}

/** Writes the files of a program into the folder of a name under the programs, in place of what was there; answers the
    folder. Refused, with nothing left behind, where a name or a path is none of the folder's. */
export async function putProgram(programs: string, folder: string, files: readonly ToolFetchedFile[]): Promise<string> {
  if (!PLAIN.test(folder)) {
    throw new Error(`${JSON.stringify(folder)} is no name of a folder of programs.`);
  }
  for (const file of files) {
    const refused = fetchedRefused(file.path);
    if (refused) {
      throw new Error(refused);
    }
  }
  const made = join(programs, `.${folder}.new`);
  const final = join(programs, folder);
  await rm(made, { recursive: true, force: true });
  try {
    for (const file of files) {
      const to = join(made, ...file.path.split('/'));
      await mkdir(dirname(to), { recursive: true });
      await writeFile(to, file.bytes);
      if (file.runs) {
        await chmod(to, 0o755);
      }
    }
    await rm(final, { recursive: true, force: true });
    await rename(made, final);
  } catch (error) {
    await rm(made, { recursive: true, force: true });
    throw error;
  }
  return final;
}

/** The folder of a fetched program a path is in, where it is in one: the folder right under the programs. */
export function programOf(programs: string, path: string): string | undefined {
  if (!path || !isAbsolute(path)) {
    return undefined;
  }
  const within = relative(programs, path);
  const [folder] = within.split(sep);
  return folder && !within.startsWith('..') && !isAbsolute(within) && PLAIN.test(folder)
    ? join(programs, folder)
    : undefined;
}

/** Takes the fetched program a path is in away; false where the path is in none. */
export async function removeProgram(programs: string, path: string): Promise<boolean> {
  const folder = programOf(programs, path);
  if (!folder) {
    return false;
  }
  await rm(folder, { recursive: true, force: true });
  return true;
}
