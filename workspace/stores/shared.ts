/* What the stores of the program share: the object that answers the calls, the accounts, the folders of the system, and
   who a call is made by. */
import { Refused } from '../../src/storage/backend';
import type { Call, Server } from '../../src/storage/backends/common/server/core';
import type { Account, Accounts, Clock, StartCode } from '../accounts';
import type { Links } from '../links';
import type { Folders } from '../system';
import type { CatalogueSnapshot } from '../../src/storage/gen/adp/storage/v1/catalogue_pb';
import type { Timing, Watcher } from '../watch';
import type { OpenProjects } from './opened';

/* a project as an account's list keeps it */
export interface Listed {
  id: string;
  name: string;
  colour: string;
  /* the folder of the clone, and the project's root folder in it, with / between its folders */
  repository: string;
  root: string;
}

/* where a project is: its repository, or its own folder where it is in none, its root folder from the root of that
   with / between its folders, and what its .adp calls it; its id is made of where it is */
export interface Placed {
  id: string;
  name: string;
  repository: string;
  root: string;
}

export interface Workspace {
  server: Server;
  accounts: Accounts;
  startCode: StartCode;
  folders: Folders;
  /* what the Workspace field of the sign-in page shows: the computer's name */
  name: string;
  clock: Clock;
  /* the kinds of item as a real workspace has them (research R8) */
  catalogue: CatalogueSnapshot;
  /* what follows a link of a project, with the clones it keeps in the data folder */
  links: Links;
  /* the projects that are open, and a project of an account's list by its id */
  opened: OpenProjects;
  listed: (account: Account, projectId: string) => Promise<Listed | undefined>;
  /* the project the program was started on, where it was started on one (contracts/workspace-service.md) */
  started?: Placed;
  /* how a project's folder is watched, where a test says so: the system's own watching and its usual times otherwise */
  watching?: { watcher?: Watcher; timing?: Timing };
  /* writes a line of the program's own output; never a password, a sign-in or a file's content */
  says: (text: string) => void;
}

/* the calls a connection is answered before anybody signed in over it (FR-050) */
export const SIGNED_OUT = 'signed-out';
export const signedOut = (): Refused => new Refused(SIGNED_OUT, 'Sign in to go on.');

/* the account a call is made by; a call over a connection nobody is signed in over is refused */
export function accountOf(workspace: Workspace, call: Call): Account {
  const account = workspace.accounts.byId(call.connection?.account ?? '');
  if (!account) throw signedOut();
  return account;
}
