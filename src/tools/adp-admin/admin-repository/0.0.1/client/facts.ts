import type { HostAdministration, Item, ToolHost } from '../../../../../core/client/common/tool/kit';

export type Details = Awaited<ReturnType<HostAdministration['repository']>>;
const details = new Map<string, Details>();
const asked = new Set<string>();
/* the details of a repository; none until they are there, and the parts are drawn again when they are */
export function detailsOf(host: ToolHost, repository: Item): Details | undefined {
  if (!asked.has(repository.id)) {
    asked.add(repository.id);
    host.administration.repository(repository.id).then(
      read => {
        details.set(repository.id, read);
        host.shell.redraw({ sheet: true });
      },
      () => asked.delete(repository.id),
    );
  }
  return details.get(repository.id);
}
/* asks for them again, as after something was done in the repository */
export function readAgain(host: ToolHost, repository: Item): void {
  asked.delete(repository.id);
  detailsOf(host, repository);
}

let sizes: Promise<void> | null = null;
/* what a workspace or a repository takes on disk, as far as it was counted; nothing where it never was */
export function sizeOf(
  host: ToolHost,
  item: Item,
): { state: 'done' | 'counting' | 'stopped' | 'gone'; bytes: number; files: number; at: string } | undefined {
  sizes ??= host.administration.loadSizes().then(() => {
    host.shell.redraw({ sheet: true });
  });
  return host.administration.sizes.get(item.id);
}
/* counts it, or stops the count; how far it is arrives by itself */
export const calculate = (host: ToolHost, item: Item): void => {
  host.administration.calculateSize(item.id).then(() => {
    host.shell.redraw({ sheet: true });
  }, host.hierarchy.refused);
};
export const stop = (host: ToolHost, item: Item): void => {
  host.administration.stopSize(item.id).then(() => {
    host.shell.redraw({ sheet: true });
  }, host.hierarchy.refused);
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
  if (!size) {
    return 'Not calculated';
  }
  if (size.state === 'counting') {
    return `Counting… ${bytes(size.bytes)} in ${files(size.files)} so far`;
  }
  if (size.state === 'gone') {
    return 'Its folder is not there';
  }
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
