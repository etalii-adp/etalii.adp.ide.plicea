/* Names on disk, as the form of a project has them (project-format.md, section 4): the name a new element gets, and the
   names a folder cannot hold. Nothing here reads a disk. */
import { slug } from '../storage/rules/names-and-paths';

/* the names Windows keeps for itself, with or without an ending */
const RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i;
/* what no file name holds on every system a clone can be on */
const REFUSED = /[\\/:*?"<>|\u0000-\u001f\u007f]/;

/* why a name cannot be the name of a file or folder, or nothing when it can */
export function refusedName(name: string): string | undefined {
  if (!name) {
    return 'A name on disk cannot be empty.';
  }
  if (name === '.' || name === '..') {
    return `"${name}" is not a name of a file or folder.`;
  }
  if (REFUSED.test(name)) {
    return `"${name}" holds a character a file name cannot have: \\ / : * ? " < > | or a control character.`;
  }
  if (/[ .]$/.test(name)) {
    return `"${name}" ends in a space or a dot, which Windows does not keep.`;
  }
  if (RESERVED.test(name)) {
    return `"${name}" is a name Windows keeps for itself.`;
  }
  return undefined;
}

/* how two names are compared where a disk does not tell capitals apart */
export const foldedName = (name: string): string => name.normalize('NFC').toLowerCase();
export const sameOnDisk = (a: string, b: string): boolean => foldedName(a) === foldedName(b);

/* why a name cannot be added to a folder that holds these names already, or nothing when it can */
export function refusedIn(name: string, taken: Iterable<string>): string | undefined {
  const refused = refusedName(name);
  if (refused) {
    return refused;
  }
  for (const other of taken) {
    if (other === name) {
      return `"${name}" is there already.`;
    } else if (sameOnDisk(other, name)) {
      return `"${name}" differs from "${other}" only in its capitals, which not every disk can tell apart.`;
    }
  }
  return undefined;
}

/* the name a new element gets on disk: made from its name, with the ending of its kind for one that is kept as one
   file, and a number after it when the folder has that name already */
export function newDiskName(name: string, suffix: string, taken: Iterable<string>): string {
  const held = [...taken];
  const base = slug(name) || 'item';
  for (let n = 1; ; n++) {
    const candidate = (n === 1 ? base : `${base}-${n}`) + suffix;
    if (!refusedName(candidate) && !held.some(other => sameOnDisk(other, candidate))) {
      return candidate;
    }
  }
}

/** Whether a kind's stored ending is a whole name of a file (package.json), which a file of the kind has as it is,
    rather than an ending after a name of its own (.slnx). */
export const wholeName = (stored: string): boolean => /^[^.@]/.test(stored) && !stored.includes('/');
