/* The program's storage: one object that answers the calls of the contract for every page it serves, and what a
   connection is let do. Before somebody signed in over a connection it is answered only the calls of signing in
   (FR-050). It answers who is signed in, a person's settings and list of projects, the catalogue of a real workspace,
   and what is in a project's folder, read a level at a time and changed as a command changes it: as a whole, or not
   at all. */
import { Server } from '../common/core';
import { icons } from '../common/catalogue';
import { serveOn } from '../backends/common/wire/service';
import type { Socket } from '../backends/common/wire/socket';
import { methodName } from '../../storage/backend';
import { Catalogue } from '../../storage/gen/adp/storage/v1/catalogue_pb';
import { realCatalogue } from './stores/catalogue';
import { serveContent } from './stores/content/serve-content';
import { serveStores } from './store-host';
import { serveHistory } from './stores/history';
import { OpenProjects } from './stores/opened/open-projects';
import { serveLevels } from './stores/levels';
import { serveLayers } from './stores/layers/serve-layers';
import { serveOthers } from './stores/others';
import { serveToolCalls } from './tool-calls';
import { serveSolution } from './stores/solution';
import { serveStatus } from './stores/status';
import { Identity } from '../../storage/gen/adp/storage/v1/identity_pb';
import { join, relative, sep } from 'node:path';
import { Accounts, StartCode, type Clock } from './accounts';
import { Links } from './links/links-class';
import { serveIdentity } from './stores/identity';
import { serveProjects } from './stores/projects/serve-projects';
import { notSetUp, signedOut, type Workspace } from './stores/shared';
import type { Folders } from './system';
import { FORMER_FOLDER, USERS_FOLDER } from './admin/data-folder';
import type { DataFolder } from './admin/data-folder-class';
import { isWithin } from './where';
import { Users } from './admin/users';

const IDENTITY: ReadonlySet<string> = new Set(Object.values(Identity.method).map(methodName));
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

/* Makes the workspace of a program: its folders, accounts, server and the stores that answer. */
export async function makeWorkspace(given: {
  folders: Folders;
  name: string;
  startCode?: StartCode;
  clock?: Clock;
  says?: ((text: string) => void) | undefined;
  watching?: Workspace['watching'];
  started?: Workspace['started'];
  open?: Workspace['open'];
  /* the data folder, once one is chosen (spec 101): given, the users in it and the accounts are held together */
  data?: () => DataFolder | undefined;
  /* this moment as a time in UTC, where a test says so */
  now?: () => string;
  /* scrypt's cost for a password that is kept: only a test hands in another than the one accounts.ts has */
  passwordCost?: number;
  /* how a collaboration connects, and its shared view, from the deployment (spec 102, R11) */
  collaborate?: Workspace['collaborate'];
  sharedView?: string;
  /* the online version in a browser (spec 105, amendment 1) */
  inBrowser?: Workspace['inBrowser'];
  /* what is connected besides the files: the example parts, where the service runs on the examples (spec 109) */
  parts?: Workspace['parts'];
}): Promise<Workspace> {
  const clock = given.clock ?? { now: () => Date.now(), wait: ms => new Promise(done => setTimeout(done, ms)) };
  const workspace: Workspace = {
    server: new Server(),
    accounts: await Accounts.open(given.folders.data, clock, undefined, given.passwordCost),
    startCode: given.startCode ?? new StartCode(),
    folders: given.folders,
    name: given.name,
    ...(given.collaborate ? { collaborate: given.collaborate } : {}),
    ...(given.sharedView ? { sharedView: given.sharedView } : {}),
    ...(given.inBrowser ? { inBrowser: given.inBrowser } : {}),
    ...(given.parts ? { parts: given.parts } : {}),
    clock,
    catalogue: realCatalogue(undefined, !!given.parts?.ownTools),
    links: new Links(join(given.folders.data, 'links')),
    opened: undefined as never,
    listed: () => Promise.resolve(undefined),
    watching: given.watching,
    started: given.started,
    open: given.open,
    users: undefined,
    says:
      given.says ??
      (() => {
        /* nobody reads it */
      }),
  };
  workspace.opened = new OpenProjects(workspace);
  if (given.data) {
    workspace.users = new Users(workspace.accounts, given.data, given.folders, given.now);
  }
  /* with a data folder, a link reads no folder of the data folder but those of the account whose project it is in */
  if (given.data) {
    workspace.links.confine = (folder, project) => confinedLink(given.data?.(), folder, project);
  }
  const drawn = icons();
  workspace.server.on(Catalogue.method.read, () => workspace.catalogue);
  workspace.server.on(Catalogue.method.readIcons, () => drawn);
  serveIdentity(workspace);
  serveProjects(workspace);
  serveSolution(workspace);
  serveContent(workspace);
  serveStatus(workspace);
  serveHistory(workspace);
  serveLevels(workspace);
  /* what the tools answer of the storage contract, as git storage answers Git (etalii.adp spec 113) */
  serveStores(workspace);
  serveOthers(workspace);
  serveLayers(workspace);
  /* what a tool's page asks its own service (etalii.adp spec 119, part A) */
  serveToolCalls(workspace);
  return workspace;
}

/* serves a page over its connection: the sign-in its hello carries is looked up, and from then on every call is held
   against who is signed in over the connection at that moment */
/* before, where given, is waited for ahead of every call but Identity's: the online version brings its clone up then, so that
   signing in fetches nothing of the repository (etalii.adp spec 105, amendment 1, research R13) */
export function attach(workspace: Workspace, socket: Socket, before?: (account: string) => Promise<void>): void {
  serveOn(workspace.server, socket, {
    peer: 'adp-workspace',
    greeted: (hello, connection) => {
      connection.account = workspace.accounts.who(hello.session)?.id ?? '';
    },
    allow: (method, connection) => {
      /* until the administration portal is set up, nothing of the user portal is answered (spec 101, FR-010) */
      if (workspace.open && !workspace.open()) {
        throw notSetUp();
      }
      if (!WITHOUT_SIGN_IN.has(method) && !workspace.accounts.byId(connection.account)) {
        throw signedOut();
      }
      if (before && !IDENTITY.has(method)) {
        return before(connection.account);
      }
    },
  });
}

/* Why a link of a project may not read a folder of this computer: a folder in the data folder is read by a link of a
   project in the same person's folder alone (users/<person> or former/<person>), and by none of a project outside the
   data folder. */
export function confinedLink(data: DataFolder | undefined, folder: string, project: string): string | undefined {
  if (!data || !isWithin(data.root, folder)) {
    return undefined;
  }
  const areaOf = (path: string): string | undefined => {
    if (!isWithin(data.root, path)) {
      return undefined;
    }
    const [top, person] = relative(data.root, path).split(sep);
    return person && (top === USERS_FOLDER || top === FORMER_FOLDER) ? join(data.root, top, person) : undefined;
  };
  const area = areaOf(project);
  return area && isWithin(area, folder)
    ? undefined
    : `${folder} is a folder of another account, which a link reads nothing of.`;
}
