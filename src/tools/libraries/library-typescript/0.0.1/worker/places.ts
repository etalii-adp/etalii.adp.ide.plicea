/* Where the compiler finds what it is handed. It knows whole paths alone, so the folder that is checked stands a few
   folders deep, with room above it for what a project has beside it; the declarations that come with the library stand
   at the top, where a package is looked for last, so that an installed one is found before. */

const DEPTH = 12;
const above = Array.from({ length: DEPTH }, (_, at) => `~${at + 1}`);
/** the folder that is checked */
export const ROOT = `/${above.join('/')}`;
/** the declarations of the language */
export const LANGUAGE = '/~language';
/** the packages that come with the library */
export const PACKAGES = '/node_modules';

/** The whole path of one from the folder that is checked. */
export function whole(path: string): string {
  const parts = [...above];
  for (const part of path.split('/')) {
    if (part === '..') {
      parts.pop();
    } else if (part && part !== '.') {
      parts.push(part);
    }
  }
  return `/${parts.join('/')}`;
}
/** A whole path as one from the folder that is checked. */
export function fromRoot(path: string): string {
  if (path === ROOT) {
    return '';
  }
  if (path.startsWith(`${ROOT}/`)) {
    return path.slice(ROOT.length + 1);
  }
  const parts = path.split('/').filter(Boolean);
  let same = 0;
  while (same < DEPTH && parts[same] === above[same]) {
    same++;
  }
  return [...Array.from({ length: DEPTH - same }, () => '..'), ...parts.slice(same)].join('/');
}
/** Whether a path is one of the folders the checked one stands in, which are there whatever a project holds. */
export const holdsRoot = (path: string): boolean => path === '/' || ROOT === path || ROOT.startsWith(`${path}/`);
/** A text of the compiler with the paths in it as a person knows them. */
export const said = (text: string): string =>
  text.replace(/\/~1(?:\/[^\s'",;:)]*)?/g, path => fromRoot(path) || '.').replaceAll(`${LANGUAGE}/`, '');
