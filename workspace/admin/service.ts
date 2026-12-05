/* The storage of the administration portal (spec 101, research R1, R4): an object of its own that answers the calls
   of the contract for the pages under admin/. The administrator signs in through Identity, answered from accounts
   that hold the administrator alone, so a sign-in of the user portal is nothing here and the other way around. Admin
   answers how far the program is set up, and sets it up. */
import { join } from 'node:path';
import { adminCatalogue } from '../../src/storage/backends/common/catalogue/admin';
import { icons } from '../../src/storage/backends/common/catalogue';
import { Server } from '../../src/storage/backends/common/server/core';
import { serveOn } from '../../src/storage/backends/common/wire/service';
import type { Socket } from '../../src/storage/backends/common/wire/socket';
import { methodName, Refused } from '../../src/storage/backend';
import { Admin, AdminState } from '../../src/storage/gen/adp/storage/v1/admin_pb';
import { Catalogue } from '../../src/storage/gen/adp/storage/v1/catalogue_pb';
import { Identity } from '../../src/storage/gen/adp/storage/v1/identity_pb';
import { Projects } from '../../src/storage/gen/adp/storage/v1/projects_pb';
import { initialsOf } from '../../src/storage/text';
import type { Clock, StartCode } from '../accounts';
import { Links } from '../links';
import { refOf } from '../project';
import { serveContent } from '../stores/content';
import { serveGit } from '../stores/git';
import { serveHistory } from '../stores/history';
import { serveIdentity } from '../stores/identity';
import { serveLevels } from '../stores/levels';
import { OpenProjects } from '../stores/opened';
import { serveOthers } from '../stores/others';
import { codeChecked, signedOut, type Listed, type Workspace } from '../stores/shared';
import { serveSolution } from '../stores/solution';
import { serveStatus } from '../stores/status';
import { administratorEmail, DATA_PROJECT } from './data-folder';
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
  /* stops watching the data folder, when the program stops */
  close: () => void;
}

/* the id the data folder goes by as the one project of the administration portal */
export const DATA_PROJECT_ID = 'data-folder';
const NOT_HERE = (): Refused =>
  new Refused('not-here', 'The administration portal has one project, which is its data folder.');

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
  says?: (text: string) => void;
  watching?: Workspace['watching'];
}): AdminPortal {
  const server = new Server();
  const { setUp } = given;
  const accounts = setUp.accounts;
  /* What the stores of a project are served on (research R4): the same stores the user portal has, on the
     administrator's accounts, with the kinds of the administration portal, and with one project, the data folder.
     What the program keeps of it (the journal of its changes, the window's state) is in a folder of its own. */
  const own = join(given.folders.data, 'admin');
  const workspace: Workspace = {
    server,
    accounts,
    startCode: given.startCode,
    clock: given.clock,
    name: given.name,
    folders: { data: own, settings: join(given.folders.settings, 'admin') },
    catalogue: adminCatalogue(),
    links: new Links(join(own, 'links')),
    opened: undefined as never,
    listed: () => Promise.resolve(listed()),
    watching: given.watching,
    form: DATA_PROJECT,
    commitsAs: account => ({ name: account.name, email: administratorEmail(account.name) }),
    says:
      given.says ??
      (() => {
        /* nobody reads it */
      }),
  };
  workspace.opened = new OpenProjects(workspace);
  /* the data folder as a project of a list: there once it is chosen and can be used */
  const listed = (): Listed | undefined =>
    setUp.data
      ? { id: DATA_PROJECT_ID, name: 'Administration', colour: 'teal', repository: setUp.dataFolder, root: '' }
      : undefined;
  /* Identity as the user portal has it, with settings of its own */
  serveIdentity(workspace, false);
  const drawn = icons();
  server.on(Catalogue.method.read, () => workspace.catalogue);
  server.on(Catalogue.method.readIcons, () => drawn);
  serveSolution(workspace);
  serveContent(workspace);
  serveStatus(workspace);
  serveHistory(workspace);
  serveLevels(workspace);
  serveGit(workspace);
  serveOthers(workspace);
  /* Projects: the one there is, read and opened; nothing is added to the list, cloned, made or taken off it */
  let revision = 1;
  const project = async (errors = 0) => {
    const about = listed();
    if (!about) return undefined;
    const ref = await refOf(about.repository);
    return {
      id: about.id,
      name: about.name,
      initials: initialsOf(about.name),
      colour: about.colour,
      path: about.repository,
      branch: ref,
      repository: about.repository,
      ref,
      errors,
    };
  };
  server.on(Projects.method.read, async () => {
    const one = await project();
    return { revision, projects: one ? [one] : [], lastOpenedId: one?.id ?? '', startedId: one?.id ?? '' };
  });
  server.on(Projects.method.open, async (request, call) => {
    if (request.projectId !== listed()?.id) throw new Refused('unknown', 'That project is not in your list.');
    const opened = await workspace.opened.of(call, request.projectId);
    await opened.disk.ready();
    revision++;
    return { project: await project(opened.disk.errors().length) };
  });
  const notHere = (): never => {
    throw NOT_HERE();
  };
  server.on(Projects.method.add, notHere);
  server.on(Projects.method.clone, notHere);
  server.on(Projects.method.create, notHere);
  server.on(Projects.method.forget, notHere);
  server.on(Projects.method.createWorkspace, notHere);
  server.on(Projects.method.renameWorkspace, notHere);
  server.on(Projects.method.deleteWorkspace, notHere);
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
  return { server, setUp, close: () => workspace.opened.close() };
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
