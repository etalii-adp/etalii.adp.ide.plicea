/* What the program knows of the repositories and of what folders take on disk, as the table of a workspace, the form
   of a repository and the Properties say it. The details of git of a repository are asked once it shows and again
   when asked; the sizes are read once and kept as the storage tells how far a count is. Nothing of either
   authenticates: an address is shown without what signs in (the program takes that out). */
import { repaint } from '../../../common/ide/repaint';
import { refused, storage } from '../../../common/ide/storage';
import type { Item } from '../../../common/ide/types';

export type Details = Awaited<ReturnType<typeof storage.admin.repository>>;
const details = new Map<string, Details>();
const asked = new Set<string>();
/* the details of a repository; none until they are there, and the parts are drawn again when they are */
export function detailsOf(repository: Item): Details | undefined {
  if (!asked.has(repository.id)) {
    asked.add(repository.id);
    storage.admin.repository(repository.id).then(
      read => {
        details.set(repository.id, read);
        repaint('editor', 'properties');
      },
      () => asked.delete(repository.id),
    );
  }
  return details.get(repository.id);
}
/* asks for them again, as after something was done in the repository */
export function readAgain(repository: Item): void {
  asked.delete(repository.id);
  detailsOf(repository);
}

let sizes: Promise<void> | null = null;
/* what a workspace or a repository takes on disk, as far as it was counted; nothing where it never was */
export function sizeOf(item: Item) {
  sizes ??= storage.admin.loadSizes().then(() => repaint('editor', 'properties'));
  return storage.admin.sizes.get(item.id);
}
/* counts it, or stops the count; how far it is arrives by itself */
export const calculate = (item: Item): void => {
  storage.admin.calculateSize(item.id).then(() => repaint('editor', 'properties'), refused);
};
export const stop = (item: Item): void => {
  storage.admin.stopSize(item.id).then(() => repaint('editor', 'properties'), refused);
};

const UNITS = ['bytes', 'KB', 'MB', 'GB', 'TB'];
/* bytes as a person reads them: 1.5 MB */
export function bytes(count: number): string {
  let unit = 0;
  let left = count;
  while (left >= 1024 && unit < UNITS.length - 1) {
    left /= 1024;
    unit++;
  }
  return `${unit && left < 10 ? left.toFixed(1) : Math.round(left)} ${UNITS[unit]}`;
}
const files = (count: number): string => `${count.toLocaleString('en')} file${count === 1 ? '' : 's'}`;
/* what a size says: how far a count is, what it came to, or that there is none */
export function sizeWords(size: ReturnType<typeof sizeOf>): string {
  if (!size) return 'Not calculated';
  if (size.state === 'counting') return `Counting… ${bytes(size.bytes)} in ${files(size.files)} so far`;
  if (size.state === 'gone') return 'Its folder is not there';
  const counted = `${bytes(size.bytes)} in ${files(size.files)}`;
  return size.state === 'stopped' ? `More than ${counted} (stopped)` : counted;
}
/* a time in UTC as a day and a time of day, as this browser writes them; nothing where there is none */
export const when = (time: string): string =>
  time ? new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '';
/* what is checked out, in words: a branch by its name, a tag or a commit as what it is */
export const checkedOut = (read: Details | undefined): string =>
  !read
    ? ''
    : !read.repository
      ? 'No repository'
      : read.checkedOut.kind === 'branch'
        ? read.checkedOut.name
        : `${read.checkedOut.kind} ${read.checkedOut.name}`;
