/* The paths the service of the Python tools works with: those of the computer it runs on, with the separators they have,
   and those it tells a page, from the folder of the item with forward slashes, so that the page finds the item each is
   about. */
import type { ToolCallIo } from '../../../../core/platform/service/tool-service';

const separatorOf = (path: string): string => (path.includes('\\') && !path.includes('/') ? '\\' : '/');
export const slashed = (path: string): string => path.replaceAll('\\', '/');
/** The folder a path is in. */
export const folderOf = (path: string): string =>
  path.slice(0, Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')));
/** A path joined to a folder, with each .. taken with the folder before it, as a member may be beside the workspace. */
export const joined = (folder: string, ...parts: string[]): string => {
  const whole = slashed(folder).split('/');
  for (const part of parts.flatMap(one => slashed(one).split('/'))) {
    if (part === '..') {
      whole.pop();
    } else if (part && part !== '.') {
      whole.push(part);
    }
  }
  return whole.join(separatorOf(folder));
};
/** A path from a folder, with forward slashes; one outside that folder keeps its whole path. */
export const fromFolder = (folder: string, path: string): string => {
  const base = `${slashed(folder).replace(/\/$/, '')}/`;
  const whole = slashed(path);
  if (whole === base.slice(0, -1)) {
    return '';
  }
  return whole.toLowerCase().startsWith(base.toLowerCase()) ? whole.slice(base.length) : whole;
};
export const isWhole = (path: string): boolean => /^(?:[a-z]:)?[\\/]/i.test(path);
/** The text of a file; nothing where it is not there. */
export const textAt = (io: ToolCallIo, path: string): Promise<string | null> =>
  io.files.read(path).then(
    bytes => new TextDecoder().decode(bytes),
    () => null,
  );
