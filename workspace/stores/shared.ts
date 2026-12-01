/* What the stores of the program share: the object that answers the calls, the accounts, the folders of the system, and
   who a call is made by. */
import { Refused } from '../../src/storage/backend';
import type { Call, Server } from '../../src/storage/backends/common/server/core';
import type { Account, Accounts, Clock, StartCode } from '../accounts';
import type { Folders } from '../system';

export interface Workspace {
  server: Server;
  accounts: Accounts;
  startCode: StartCode;
  folders: Folders;
  /* what the Workspace field of the sign-in page shows: the computer's name */
  name: string;
  clock: Clock;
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
