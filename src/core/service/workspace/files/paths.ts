/* Holding a path inside its folders (research R15; contracts/workspace-service.md, "Paths"). A page names a file by a
   path in an owner's folder, never by a whole path. Such a path is checked as it is written, joined to the folder,
   resolved through every link in the file system, and refused unless what it resolves to is inside a folder the
   program was given. A link that leads out of them is listed as a file and never followed. */
import { dirname, join, sep } from 'node:path';
import { Refused } from '../../../storage/backend';
import { refusedName } from '../../../disk/names';
import { lstatIfThere, readdir, realpath, stat } from '../../../files';

export const OUTSIDE = 'outside';
const outside = (path: string, why: string): Refused => new Refused(OUTSIDE, `${path || 'The path'} ${why}`);

/* The names a path is made of, with / between them, from a folder down; none for the folder itself. Refused where it
   is a whole path, climbs, or holds a name no folder of a project holds (project-format.md, section 4). */
export function partsOf(path: string): string[] {
  if (path.includes('\0')) {
    throw outside('', 'holds a character no path has.');
  }
  if (/^([/\\]|[A-Za-z]:)/.test(path)) {
    throw outside(path, 'is a whole path, and a file is named from its folder.');
  }
  if (path.includes('\\')) {
    throw outside(path, 'is written with \\ and a path has / between its folders.');
  }
  if (!path) {
    return [];
  }
  const parts = path.split('/');
  for (const part of parts) {
    if (part === '..' || part === '.') {
      throw outside(path, 'leaves its folder.');
    }
    const refused = refusedName(part);
    if (refused) {
      throw outside(path, `is not a path of a project: ${refused}`);
    }
  }
  return parts;
}

/* where a path really is: every link in the file system resolved, also for a file that is not there yet, whose
   folders are resolved as far as they are there */
async function realOf(path: string): Promise<string> {
  const missing: string[] = [];
  for (let at = path; ; at = dirname(at)) {
    try {
      return join(await realpath(at), ...missing);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if ((code !== 'ENOENT' && code !== 'ENOTDIR') || dirname(at) === at) {
        throw error;
      }
      missing.unshift(at.slice(dirname(at).length).replace(/^[/\\]/, ''));
    }
  }
}

/* one name a folder holds */
export interface Entry {
  name: string;
  folder: boolean;
  /* a link in the file system that leads out of the folders the program was given: it is listed, and never read */
  leadsOut: boolean;
}

/* The folders the program reads and writes in: a project's root folder, the folder of a link it holds, the program's
   own folders of the system. */
export class Roots {
  private readonly given: readonly string[];

  private constructor(given: readonly string[]) {
    this.given = given;
  }

  /* the folders, each as it really is */
  static async of(...folders: string[]): Promise<Roots> {
    return new Roots(await Promise.all(folders.map(folder => realOf(folder))));
  }
  /* the same folders and more */
  async with(...folders: string[]): Promise<Roots> {
    return new Roots([...this.given, ...(await Promise.all(folders.map(folder => realOf(folder))))]);
  }

  /* true where a place, as it really is, is one of the folders or inside one */
  holds(real: string): boolean {
    return this.given.some(folder => real === folder || real.startsWith(folder.endsWith(sep) ? folder : folder + sep));
  }

  /* Where a path in a folder really is. Refused with `outside` unless the path is one of a project and what it
     resolves to is inside the folders. */
  async resolve(folder: string, path: string): Promise<string> {
    const real = await realOf(join(folder, ...partsOf(path)));
    if (!this.holds(real)) {
      throw outside(path, 'leads out of the folders of the project.');
    }
    return real;
  }

  /* What a folder holds, by name. A link in the file system is what it leads to where that is inside the folders, and
     a file that is never read where it leads out or nowhere. */
  async list(folder: string): Promise<Entry[]> {
    const real = await realOf(folder);
    if (!this.holds(real)) {
      throw outside('', 'leads out of the folders of the project.');
    }
    const entries = await readdir(real, { withFileTypes: true });
    return Promise.all(
      entries.map(async (entry): Promise<Entry> => {
        if (!entry.isSymbolicLink()) {
          return { name: entry.name, folder: entry.isDirectory(), leadsOut: false };
        }
        try {
          const to = await realpath(join(real, entry.name));
          if (!this.holds(to)) {
            return { name: entry.name, folder: false, leadsOut: true };
          }
          return { name: entry.name, folder: (await stat(to)).isDirectory(), leadsOut: false };
        } catch {
          /* a link that leads nowhere */
          return { name: entry.name, folder: false, leadsOut: true };
        }
      }),
    );
  }

  /* true where a name in a folder is a link in the file system */
  static async isLink(path: string): Promise<boolean> {
    return (await lstatIfThere(path))?.isSymbolicLink() ?? false;
  }
}
