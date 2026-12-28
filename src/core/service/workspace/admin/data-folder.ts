/* The data folder (spec 101, contracts/data-folder.md): the folder in which the data of all users is kept, as the
   program makes, reads and adds to it. It is a project in the form every project has (project-format.md) and a git
   repository of its own. What is written here is a change of that repository like any other, which the administrator
   commits in the administration portal; the one commit the program makes itself is "Set up the data folder".

   Nothing that authenticates is ever written here: a user's file holds the account's email, state and day, and the
   settings that belong to no project. */
import { SETTINGS_FILE, slug } from '../../../storage/rules/names-and-paths';
import { toolOf } from '../../../platform/kind';
import type { AccountLine, Entry, KeptSettings, Settings } from '../../../platform/adp-file';
import type { RepositoryDocument } from '../../../disk/repository';
import { readText, statIfThere } from '../../../files';
import { SHARED_HEADER } from '../../../disk/pairs-of';
import { join } from 'node:path';
import { readSettings } from '../../../disk/write-settings';
import { ignored } from '../../../log';

const VERSION = '0.0.1';
const typed = (name: string): string => `adp/admin-${name}@${VERSION}`;
export const PORTAL_KIND = typed('portal');
export const USERS_KIND = typed('users');
export const USER_KIND = typed('user');
export const WORKSPACE_KIND = typed('workspace');
export const REPOSITORY_KIND = typed('repository');
export const USERS_FOLDER = 'users';
/* the users that were deleted with their data kept */
export const FORMER_FOLDER = 'former';
export const FORMER_NAME = 'Without a user';
/* the first workspace of every user */
export const DEFAULT_WORKSPACE = 'Default';
/* what the data folder's git never tracks: a person's own overrides, a preview, and every folder in a workspace,
   which is a clone with a git of its own (the folder contract, section 2) */
export const IGNORED = ['.user.adp', 'preview.cache', '/users/*/*/*/', '/former/*/*/*/'] as const;

/* the address the administrator's commits carry: one that is nobody's, since the administrator has none */
export const administratorEmail = (name: string): string => `${slug(name) || 'administrator'}@administration.invalid`;

/* The data folder as the one project of the administration portal (spec 101, FR-037, FR-045): its root is of the
   portal's kind; every folder in a workspace is closed to it, which are the folders git of the data folder ignores,
   so that nothing of a user's repository is an element, is read or is answered; and its users, workspaces and
   repositories are added, deleted and moved by the calls of the portal, each leaving its folder where it is. */
const IN_WORKSPACE = new Set([USERS_FOLDER, 'former']);
export const DATA_PROJECT = {
  rootKind: toolOf(PORTAL_KIND),
  closed: (path: string, folder: boolean): boolean => {
    const names = path.split('/').filter(Boolean);
    return IN_WORKSPACE.has(names[0] ?? '') && (names.length > 4 || (folder && names.length === 4));
  },
  closedWords: 'What is in a folder of a workspace is its user’s, and is not read here.',
  managed: true,
} as const;
export const ATTRIBUTES = '*.adp text eol=lf merge=union';
export const BRANCH = 'main';
export const FIRST_COMMIT = 'Set up the data folder';

export interface DataUser {
  /* the account's id */
  id: string;
  name: string;
  /* the name of the user's folder, under users/ */
  folder: string;
  account: AccountLine;
  settings: KeptSettings;
  /* true for one that was deleted with its data kept: its folder is with the users without a user */
  former?: boolean;
}
/* whose a workspace is: a user by its folder, or one that was deleted with its data kept */
export type Owner = Pick<DataUser, 'folder'> & { former?: boolean };
/* something of the data folder that is deleted for good, by its id */
export type Deletable =
  | { kind: 'former'; user: DataUser & { former: true } }
  | { kind: 'workspace'; user: DataUser; workspace: DataWorkspace; last: boolean }
  | {
      kind: 'repository';
      user: DataUser;
      workspace: DataWorkspace;
      repository: { id: string; name: string; file: string; repository: RepositoryDocument };
    };
export interface DataWorkspace {
  id: string;
  name: string;
  /* the name of its folder, in the user's folder */
  folder: string;
}
/* something of the data folder that is not as its form has it: the file, by its path from the root, and what is
   said of it; a warning where the rest of the file is used all the same */
export interface Problem {
  file: string;
  says: string;
  warning?: true;
}
export interface Making {
  /* who the first commit is by */
  administrator: string;
  /* a folder of the program's own, for the message of that commit */
  scratch: string;
  newId: () => string;
  /* this moment, as a time in UTC */
  now?: () => string;
}

export const textOf = (file: string): Promise<string | undefined> =>
  readText(file).catch(ignored('workspace/data-folder'));
export const isFolder = async (path: string): Promise<boolean> => !!(await statIfThere(path))?.isDirectory();
export const level = (id: string, name: string, kind: string, children: Entry[] = []): Settings => ({
  header: [SHARED_HEADER],
  id,
  name,
  kind,
  children,
  canvas: [],
});
/* what a folder's own .adp holds, or why it does not read */
export async function settingsIn(folder: string): Promise<Settings | { error: string } | null> {
  const text = await textOf(join(folder, SETTINGS_FILE));
  if (text === undefined) {
    return null;
  }
  const read = readSettings(text);
  return 'error' in read ? read : read.settings;
}
export const sameEmail = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();
