/* The arguments a command of Git may be given, each checked. */
import { Refused } from '../../../storage/backend';
import { nth } from '../../../platform/present';

/* ---- what a value has to be before git is handed it -------------------------------------------------------------- */

export const invalid = (words: string): Refused => new Refused('invalid', words);

/* A name of a branch, a tag or a remote branch. Not all of git's rules, which git applies itself: what is refused here
   is what could be read as something else than a name, as an option, a range or a path. */
const REF = /^(?![-/.])(?!.*(?:\.\.|\/\/|\/\.|@\{|\.lock(?:\/|$)))[^\0-\x20\x7f~^:?*[\\]+(?<![/.])$/;
/* A name of a branch or a tag, as given, refusing one that git would read as something else. */
export function ref(value: string): string {
  if (value.length > 250 || !REF.test(value) || value === '@') {
    throw invalid(`"${value}" is not a name of a branch or a tag.`);
  }
  return value;
}
/* a commit by its hash, whole or as git abbreviates it */
export function hash(value: string): string {
  if (!/^[0-9a-f]{4,64}$/.test(value)) {
    throw invalid(`"${value}" is not a commit.`);
  }
  return value;
}
/* a branch, a tag or a commit */
export const rev = (value: string): string => (/^[0-9a-f]{4,64}$/.test(value) ? value : ref(value));
/* how many, or how many to skip */
export function count(value: number): string {
  if (!Number.isInteger(value) || value < 0 || value > 1_000_000_000) {
    throw invalid(`${value} is not a count.`);
  }
  return String(value);
}
/* A file or a folder by its path from the repository's folder, with / between its folders. It stays inside the
   repository: no folder above it, nothing of git's own, and no name that begins as a drive of Windows does, which
   after a folder of the repository is that drive all the same. */
export function path(value: string): string {
  const names = value.split('/');
  if (
    !value ||
    value.includes('\0') ||
    value.includes('\\') ||
    /(^|\/)[A-Za-z]:/.test(value) ||
    names.some(name => !name || name === '.' || name === '..') ||
    nth(names, 0).toLowerCase() === '.git'
  ) {
    throw invalid(`"${value}" is not a file of this repository.`);
  }
  return value;
}
/* the repository's own folder, or a folder in it */
export const folder = (value: string): string => (value === '' || value === '.' ? '.' : path(value));
