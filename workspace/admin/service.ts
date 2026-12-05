/* The storage of the administration portal (spec 101, research R1, R4): an object of its own that answers the calls
   of the contract for the pages under admin/. The administrator signs in through Identity, answered from accounts
   that hold the administrator alone, so a sign-in of the user portal is nothing here and the other way around. Admin
   answers how far the program is set up, and sets it up. */
import { Server } from '../../src/storage/backends/common/server/core';
import { serveOn } from '../../src/storage/backends/common/wire/service';
import type { Socket } from '../../src/storage/backends/common/wire/socket';
import { methodName } from '../../src/storage/backend';
import { Admin, AdminState } from '../../src/storage/gen/adp/storage/v1/admin_pb';
import { Identity } from '../../src/storage/gen/adp/storage/v1/identity_pb';
import { initialsOf } from '../../src/storage/text';
import type { Clock, StartCode } from '../accounts';
import { serveIdentity } from '../stores/identity';
import { codeChecked, signedOut, type Workspace } from '../stores/shared';
import type { Folders } from '../system';
import type { SetUp } from './setup';

/* the calls a connection is answered before the administrator signed in over it */
const WITHOUT_SIGN_IN: ReadonlySet<string> = new Set(
  [
    Admin.method.read,
    Admin.method.setUp,
    Identity.method.read,
    Identity.method.signIn,
    Identity.method.resetPassword,
  ].map(methodName),
);

const STATES = { 'set-up': AdminState.SET_UP, folder: AdminState.FOLDER, ready: AdminState.READY } as const;

export interface AdminPortal {
  server: Server;
  setUp: SetUp;
}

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
}): AdminPortal {
  const server = new Server();
  const { setUp } = given;
  const accounts = setUp.accounts;
  /* Identity as the user portal has it, on the administrator's accounts and with settings of its own */
  const identity = {
    server,
    accounts,
    startCode: given.startCode,
    clock: given.clock,
    name: given.name,
    folders: { data: given.folders.data, settings: `${given.folders.settings}/admin` },
  } as unknown as Workspace;
  serveIdentity(identity, false);
  const withCode = codeChecked(given.startCode, given.clock);

  server.on(Admin.method.read, (_request, call) => {
    const signedIn = !!accounts.byId(call.connection?.account ?? '');
    return {
      state: STATES[setUp.state],
      offeredFolder: setUp.state === 'ready' ? '' : setUp.offered,
      folderProblem: setUp.folderProblem,
      dataFolder: signedIn ? setUp.dataFolder : '',
      userPortal: signedIn ? given.userPortal() : '',
    };
  });
  server.on(
    Admin.method.setUp,
    async (request, call) => {
      await withCode(request.startCode);
      const account = await setUp.setUp(request.name, request.password, request.folder);
      const session = await accounts.signIn(account, request.keep);
      if (call.connection) call.connection.account = account.id;
      given.onReady?.();
      return {
        user: { id: account.id, name: account.name, email: account.email, initials: initialsOf(account.name) },
        session,
      };
    },
    true,
  );
  server.on(
    Admin.method.chooseFolder,
    async request => {
      await withCode(request.startCode);
      await setUp.chooseFolder(request.folder);
      given.onReady?.();
      return {};
    },
    true,
  );
  return { server, setUp };
}

/* serves a page of the administration portal over its connection */
export function attachAdmin(portal: AdminPortal, socket: Socket): void {
  const { accounts } = portal.setUp;
  serveOn(portal.server, socket, {
    peer: 'adp-workspace-admin',
    greeted: (hello, connection) => {
      connection.account = accounts.who(hello.session)?.id ?? '';
    },
    allow: (method, connection) => {
      if (!WITHOUT_SIGN_IN.has(method) && !accounts.byId(connection.account)) throw signedOut();
    },
  });
}
