/* The folder of a repository that a project shows, and how a file of it is named in both: by its path from the
   repository's folder, as git has it, and by its path from the project's root folder, as everything else has it. For
   the project's own repository the folder is the project's root folder. For one a link reads as it is checked out it
   is the folder the link leads to, whose files are under the link in the project. */
import { SETTINGS_FILE, USER_SETTINGS_FILE } from '../../storage/rules/names-and-paths';

export interface Under {
  /* the folder from the repository's, with / between its folders; empty where the two are one */
  readonly root: string;
  /* where that folder is from the project's root folder; empty for that folder itself */
  readonly at: string;
}
/* the folder alone names one that is the project's root folder */
export type Within = string | Under;

export const rootIn = (within: Within): string => (typeof within === 'string' ? within : within.root);
const atOf = (within: Within): string => (typeof within === 'string' ? '' : within.at);

/* A path of the folder a link leads to as a path of the project. The settings files at the top of that folder are
   named <link>/./.adp: the link has files of those names of its own. */
export const underLink = (link: string, path: string): string =>
  path === SETTINGS_FILE || path === USER_SETTINGS_FILE ? `${link}/./${path}` : `${link}/${path}`;

/* a path of the project as the repository names it */
export function inRepository(within: Within): (path: string) => string {
  const [root, at] = [rootIn(within), atOf(within)];
  return path => {
    const own = at ? path.slice(at.length + 1).replace(/^\.\//, '') : path;
    return [root, own].filter(Boolean).join('/');
  };
}
/* a path of the repository as the project names it; nothing for one outside the folder */
export function inProject(within: Within): (path: string | undefined) => string | undefined {
  const [root, at] = [rootIn(within), atOf(within)];
  const inside = root ? root + '/' : '';
  return path => {
    if (!path?.startsWith(inside)) {
      return undefined;
    }
    const own = path.slice(inside.length);
    return at ? underLink(at, own) : own;
  };
}
