/* Projects, as the program answers it: each account's own list of the folders it opened as projects, kept in the data
   folder of the system and in no repository (FR-042 to FR-044). A project of the list is a folder in a clone: its
   repository, the branch or tag that is checked out there, and its root folder in it. */
import type { Listed, Placed } from './shared';
import { readText } from '../../../files';
import { readdir, realpath, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { isAbsolute, join, relative, sep } from 'node:path';
import { Refused } from '../../../storage/backend';
import { repositoryOf } from '../where';
import { SETTINGS_FILE } from '../../../storage/rules/names-and-paths';
import { readSettings } from '../../../disk/write-settings';
import { SOLUTION } from '../nodes';
import { shortGuidOf } from '../../../storage/ids';
import { branchNameTaken } from '../../../git/program/repository';
import { GitRefused } from '../../../git/program/run';
import type { RootRead } from '../../../git/program/status';

export interface Kept {
  projects: Listed[];
  lastOpenedId: string;
}
const text = async (file: string): Promise<string | null> => {
  try {
    return await readText(file);
  } catch {
    return null;
  }
};
const isFolder = async (path: string): Promise<boolean> => (await stat(path).catch(() => null))?.isDirectory() ?? false;
/* a path as the person typed it, with ~ for their own folder */
export const fromHome = (asked: string): string =>
  asked === '~' ? homedir() : /^~[\\/]/.test(asked) ? join(homedir(), asked.slice(2)) : asked;
/* The root folder that is asked for below a folder, with / between its folders and nothing where it is the folder
   itself. It is refused where it would be outside. */
export function rootAsked(given: string, within: string): string {
  const asked = given
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+|(?<!\/)\/+$/g, '');
  if (asked.split('/').includes('..') || isAbsolute(asked)) {
    throw new Refused('outside', `${given} is not a folder in ${within}.`);
  }
  return asked;
}
/* Where the project of a folder is: the folder as the computer names it, and its root folder below it where that is
   not the folder itself. Refused in words where it is no folder, or holds no project. */
export async function placed(given: string, givenRoot: string): Promise<Placed> {
  const named = given.trim();
  if (!named) {
    throw new Refused('incomplete', 'Enter the folder of the project.');
  }
  if (!isAbsolute(named)) {
    throw new Refused('not-a-folder', `${named} is not a whole path. Enter the folder as your computer names it.`);
  }
  if (!(await isFolder(named))) {
    throw new Refused('not-a-folder', `${named} is not a folder on this computer.`);
  }
  const folder = await realpath(named);
  const repository = (await repositoryOf(folder)) ?? folder;
  /* the root folder: the one that was named, from the root of the repository, or the one that is asked for below it */
  const asked = rootAsked(givenRoot, folder);
  const dir = asked ? join(folder, ...asked.split('/')) : folder;
  const root = relative(repository, dir).split(sep).join('/');
  const settings = await text(join(dir, SETTINGS_FILE));
  const read = settings === null ? null : readSettings(settings);
  if (!read || 'error' in read || read.settings.kind.split('@')[0] !== SOLUTION) {
    throw new Refused(
      'no-project',
      `${dir} holds no project: ${settings === null ? `it has no ${SETTINGS_FILE} file` : `its ${SETTINGS_FILE} file is not that of a solution`}.`,
    );
  }
  return { id: shortGuidOf(repository + '\n' + root), name: read.settings.name, repository, root };
}
/* The project the program is started on (contracts/workspace-service.md, "Starting it"): the root folder that was
   named, from the root of the repository the folder is in, and what is said where that holds no project; else the
   folder itself where it holds the .adp of a solution; else the one folder below it that does. Nothing where there is
   none, or more than one: the program lists the projects then. */
export async function startedOn(folder: string, root: string): Promise<Placed | { said: string } | undefined> {
  const at = (dir: string, below: string): Promise<Placed | { said: string }> =>
    placed(dir, below).catch((error: unknown) => {
      if (error instanceof Refused) {
        return { said: error.message };
      }
      throw error;
    });
  const itself = await at(root ? ((await repositoryOf(folder)) ?? folder) : folder, root);
  if (root || !('said' in itself)) {
    return itself;
  }
  const below: Placed[] = [];
  for (const entry of await readdir(folder, { withFileTypes: true }).catch(() => [])) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) {
      continue;
    }
    const found = await at(join(folder, entry.name), '');
    if (!('said' in found)) {
      below.push(found);
    }
  }
  return below.length === 1 ? below[0] : undefined;
}
/* what a folder is for that something is made in: how that is said, and whether what git keeps of a repository that
   holds nothing yet counts as something in it */
export interface MadeIn {
  into: string;
  empty: string;
  gitCounts: boolean;
}
export const NEW_PROJECT: MadeIn = {
  into: 'A project is made in a folder.',
  empty: 'A new project is made in an empty folder.',
  gitCounts: false,
};
/* git clones into no folder that holds anything, a repository of its own included */
export const CLONE: MadeIn = {
  into: 'A repository is cloned into a folder.',
  empty: 'A repository is cloned into an empty folder.',
  gitCounts: true,
};
/* Whether a branch can have a name, as git says; where there is no git to ask, the name is taken, and the project is
   made in no repository. */
export const branchNamed = (name: string): Promise<boolean> =>
  branchNameTaken(homedir(), name).catch((error: unknown) => error instanceof GitRefused && error.missing);

/* the workspace "Examples" of the online version, by its id and its name (spec 105, amendment 2) */
export const EXAMPLES = 'examples';
export const EXAMPLES_NAME = 'Examples';

/* Why the work of a repository is lost for good where its folder goes, in words; empty where all of it is on a remote
   (spec 105, FR-044). */
export function lossOf(read: RootRead): string {
  if (read.unavailable) {
    return 'It is no repository git can read: everything in it is lost.';
  }
  const lost: string[] = [];
  if (!read.remotes.length) {
    lost.push('it has no remote, so all of its work is lost');
  } else if (read.head && !read.upstream) {
    lost.push(`its branch ${read.branch || read.detached} was never pushed`);
  } else if (read.ahead) {
    lost.push(`${read.ahead} ${read.ahead === 1 ? 'commit is' : 'commits are'} not pushed`);
  }
  if (read.changed.length) {
    lost.push(`${read.changed.length} ${read.changed.length === 1 ? 'change is' : 'changes are'} not committed`);
  }
  return lost.length ? lost.join('; ').replace(/^./, first => first.toUpperCase()) + '.' : '';
}
