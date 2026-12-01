/* The program's storage: one object that answers the calls of the contract for every page it serves, and what a
   connection is let do. Before somebody signed in over a connection it is answered only the calls of signing in
   (FR-050). This version answers who is signed in, a person's settings and list of projects, and the catalogue; what is
   in a project is not read yet. */
import { Server } from '../src/storage/backends/common/server/core';
import { catalogue, icons } from '../src/storage/backends/common/catalogue';
import { serveOn } from '../src/storage/backends/common/wire/service';
import type { Socket } from '../src/storage/backends/common/wire/socket';
import { methodName } from '../src/storage/backend';
import { Catalogue } from '../src/storage/gen/adp/storage/v1/catalogue_pb';
import { Identity } from '../src/storage/gen/adp/storage/v1/identity_pb';
import { Accounts, StartCode, type Clock } from './accounts';
import { serveIdentity } from './stores/identity';
import { serveProjects } from './stores/projects';
import { signedOut, type Workspace } from './stores/shared';
import type { Folders } from './system';

const WITHOUT_SIGN_IN: ReadonlySet<string> = new Set(
  [
    Identity.method.read,
    Identity.method.signIn,
    Identity.method.singleSignOn,
    Identity.method.providerSignIn,
    Identity.method.createAccount,
    Identity.method.resetPassword,
  ].map(methodName),
);

export async function makeWorkspace(given: {
  folders: Folders;
  name: string;
  startCode?: StartCode;
  clock?: Clock;
}): Promise<Workspace> {
  const clock = given.clock ?? { now: () => Date.now(), wait: ms => new Promise(done => setTimeout(done, ms)) };
  const workspace: Workspace = {
    server: new Server(),
    accounts: await Accounts.open(given.folders.data, clock),
    startCode: given.startCode ?? new StartCode(),
    folders: given.folders,
    name: given.name,
    clock,
  };
  const kinds = catalogue();
  const drawn = icons();
  workspace.server.on(Catalogue.method.read, () => kinds);
  workspace.server.on(Catalogue.method.readIcons, () => drawn);
  serveIdentity(workspace);
  serveProjects(workspace);
  return workspace;
}

/* serves a page over its connection: the sign-in its hello carries is looked up, and from then on every call is held
   against who is signed in over the connection at that moment */
export function attach(workspace: Workspace, socket: Socket): void {
  serveOn(workspace.server, socket, {
    peer: 'adp-workspace',
    greeted: (hello, connection) => {
      connection.account = workspace.accounts.who(hello.session)?.id ?? '';
    },
    allow: (method, connection) => {
      if (!WITHOUT_SIGN_IN.has(method) && !workspace.accounts.byId(connection.account)) throw signedOut();
    },
  });
}
