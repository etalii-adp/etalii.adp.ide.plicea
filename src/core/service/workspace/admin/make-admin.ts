/* The service of the administration: its users, its repositories and its settings. */
import type { SetUp } from './setup';
import type { Folders } from '../system';
import type { Clock, StartCode } from '../accounts';
import type { Workspace } from '../stores/shared';
import type { GitExecutable } from '../../../git/program/executable';
import type { AdminPortal } from './service';
import { serveAdminAccounts } from './make-admin/admin-accounts';
import { serveAdminCommands } from './make-admin/admin-command';
import { serveAdminPrograms } from './make-admin/admin-programs';

/* The administration portal of a program, served beside its user portal. */
export function makeAdmin(given: {
  setUp: SetUp;
  folders: Folders;
  name: string;
  startCode: StartCode;
  clock: Clock;
  /* where the user portal is, once the program listens */
  userPortal: () => string;
  /* told when the set-up is done, so that the program can say that the user portal is open */
  onReady?: () => void;
  says?: ((text: string) => void) | undefined;
  watching?: Workspace['watching'];
  /* the user portal, once there is one: its accounts are the users' */
  users?: () => Workspace | undefined;
  /* the git there is where no program is run, as in the online version: answered as it is, and never looked for */
  git?: GitExecutable;
}): AdminPortal {
  const adminAccounts = serveAdminAccounts(given);
  const { setUp, server, workspace } = adminAccounts;
  const adminCommand = serveAdminCommands(given, adminAccounts);
  const { sizes } = adminCommand;
  serveAdminPrograms(given, adminAccounts, adminCommand);
  return {
    server,
    setUp,
    sizes,
    close: () => {
      workspace.opened.close();
    },
  };
}
