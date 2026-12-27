/* Where a project is (FR-006): the clone a folder is in, the branch or tag that is checked out there, and the root
   folder in it, read from the files git keeps without starting git. */
import { realpath, stat } from 'node:fs/promises';
import { dirname, join as onDisk, relative, resolve, sep } from 'node:path';
import { inflateSync } from 'node:zlib';
import { inFolder, readBytes, readText } from '../../files';
import { Roots } from './paths';
import { nth } from '../../platform/present';

/* a file as text, or nothing where it cannot be read */
export const textOf = async (file: string): Promise<string | null> => {
  try {
    return await readText(file);
  } catch {
    return null;
  }
};

/* the folder of the clone a folder is in: the nearest folder above it, or itself, that holds git's own */
export async function repositoryOf(folder: string): Promise<string | null> {
  for (let at = folder; ; at = dirname(at)) {
    if (await stat(onDisk(at, '.git')).catch(() => null)) {
      return at;
    }
    if (dirname(at) === at) {
      return null;
    }
  }
}
/* where git keeps its own of a clone; a worktree has a file that says where that is */
async function gitFolderOf(repository: string): Promise<string> {
  const git = onDisk(repository, '.git');
  const pointer = (await stat(git).catch(() => null))?.isFile() ? await textOf(git) : null;
  const elsewhere = pointer?.match(/^gitdir: (.+)$/m)?.[1]?.trim();
  return elsewhere ? resolve(repository, elsewhere) : git;
}
/* the commit an object that is a tag with a message names; nothing where the object is no such tag, or is packed */
async function peeled(git: string, hash: string): Promise<string | undefined> {
  try {
    const object = inflateSync(await readBytes(inFolder(git, 'objects', hash.slice(0, 2), hash.slice(2)))).toString();
    return /^tag \d+\0object ([0-9a-f]{40,64})\n/.exec(object)?.[1];
  } catch {
    return undefined;
  }
}
/* the tags of a clone by the commit each stands at, read from what git keeps of them */
async function tagsOf(git: string): Promise<Map<string, string>> {
  const byCommit = new Map<string, string>();
  const packed = (await textOf(onDisk(git, 'packed-refs'))) ?? '';
  let last = '';
  for (const line of packed.split('\n')) {
    const named = /^([0-9a-f]{40,64}) refs\/tags\/(.+)$/.exec(line);
    if (named) {
      byCommit.set(nth(named, 1), (last = nth(named, 2)));
      continue;
    }
    /* the line after a tag with a message says the commit it names */
    const commit = /^\^([0-9a-f]{40,64})$/.exec(line);
    if (commit && last) {
      byCommit.set(nth(commit, 1), last);
    }
    last = '';
  }
  const roots = await Roots.of(onDisk(git, 'refs', 'tags'));
  const loose = async (folder: string, prefix: string): Promise<void> => {
    for (const entry of await roots.list(folder).catch(() => [])) {
      if (entry.folder) {
        await loose(onDisk(folder, entry.name), prefix + entry.name + '/');
      } else {
        const hash = (await textOf(onDisk(folder, entry.name)))?.trim() ?? '';
        if (!/^[0-9a-f]{40,64}$/.test(hash)) {
          continue;
        }
        byCommit.set((await peeled(git, hash)) ?? hash, prefix + entry.name);
      }
    }
  };
  await loose(onDisk(git, 'refs', 'tags'), '');
  return byCommit;
}
/* The branch that is checked out in a clone; where none is, the tag the commit carries, or else the first seven digits
   of the commit. It is read from what git keeps of it: git itself is not run to list a project. */
export async function refOf(repository: string): Promise<string> {
  const git = await gitFolderOf(repository);
  const head = (await textOf(onDisk(git, 'HEAD')))?.trim() ?? '';
  if (head.startsWith('ref: ')) {
    return head.slice(5).replace(/^refs\/heads\//, '');
  }
  /* a worktree's tags are those of the clone it is of */
  const common = (await textOf(onDisk(git, 'commondir')))?.trim();
  const tags = await tagsOf(common ? resolve(git, common) : git);
  return tags.get(head) ?? head.slice(0, 7);
}

/* what names a project (FR-006): the folder of its clone, the branch or tag that is checked out there, and its root
   folder in it, with / between its folders */
export interface Where {
  repository: string;
  ref: string;
  root: string;
}
/* where a folder is: in the clone it is in, or in itself where it is in none */
export async function whereOf(folder: string): Promise<Where> {
  const repository = (await repositoryOf(folder)) ?? folder;
  return { repository, ref: await refOf(repository), root: relative(repository, folder).split(sep).join('/') };
}

/* The folder on this computer that an address git clones from names, as the computer really names it, or null where
   the address is that of another computer: a URL (https://, ssh://, git://), or user@host:path as git writes one.
   A file:// URL, a whole path and a path from base (where git is started) are folders here. */
export async function localPathOf(address: string, base: string): Promise<string | null> {
  const given = address.trim();
  let path: string;
  if (/^file:\/\//i.test(given)) {
    path = decodeURIComponent(new URL(given).pathname).replace(/^\/([a-zA-Z]:)/, '$1');
  } else if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(given)) {
    return null;
  } else if (/^[a-zA-Z]:[\\/]/.test(given)) {
    path = given;
  } else if (/^[^/\\]+:/.test(given)) {
    return null;
  } else {
    path = resolve(base, given);
  }
  return realpath(path).catch(() => resolve(path));
}
/* whether a path is a folder or in it */
export const isWithin = (folder: string, path: string): boolean =>
  path === folder || path.startsWith(folder.endsWith(sep) ? folder : folder + sep);
