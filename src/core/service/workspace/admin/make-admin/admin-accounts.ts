/* Signing in to the administration, its accounts and the projects they may open. */
import { Server } from '../../../calls/core';
import { join } from 'node:path';
import { type Listed, type Workspace, codeChecked } from '../../stores/shared';
import { adminCatalogue } from '../../../catalogue/admin';
import { Links } from '../../files/links/links-class';
import { DATA_PROJECT, administratorEmail } from '../data-folder';
import { OpenProjects } from '../../stores/opened/open-projects';
import { DATA_PROJECT_ID, NOT_HERE, STATES } from '../service';
import { serveIdentity } from '../../stores/identity';
import { icons } from '../../../catalogue';
import { Catalogue } from '../../../../storage/gen/adp/storage/v1/catalogue_pb';
import { serveSolution } from '../../stores/solution';
import { serveContent } from '../../stores/content/serve-content';
import { serveStatus } from '../../stores/status';
import { serveHistory } from '../../stores/history';
import { serveLevels } from '../../stores/levels';
import { serveStores } from '../../store-host';
import { serveOthers } from '../../stores/others';
import { HOST_SETTINGS, serveHostLayer } from '../../stores/layers';
import { refOf } from '../../files/where';
import { initialsOf } from '../../../../storage/text';
import { Projects } from '../../../../storage/gen/adp/storage/v1/projects_pb';
import { Refused } from '../../../../storage/backend';
import { Admin } from '../../../../storage/gen/adp/storage/v1/admin_pb';
import type { SetUp } from '../setup';
import type { Folders } from '../../system';
import type { Accounts, Clock, StartCode } from '../../accounts';
import type { GitExecutable } from '../../../../git/program/executable';

/** What the rest of it takes of this. */
export interface ServeAdminAccountsParts {
  readonly setUp: SetUp;
  readonly server: Server;
  readonly accounts: Accounts;
  readonly workspace: Workspace;
  readonly withCode: (given: string) => Promise<void>;
}

/** Signing in to the administration, its accounts and the projects they may open. */
export function serveAdminAccounts(given: {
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
}): ServeAdminAccountsParts {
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
  serveStores(workspace);
  /* the data folder opens on its users */
  serveOthers(workspace, true);
  /* the settings of the host instance, which the user portal reads from the program's settings folder */
  serveHostLayer(server, join(given.folders.settings, HOST_SETTINGS), given.folders.settings);
  /* Projects: the one there is, read and opened; nothing is added to the list, cloned, made or taken off it */
  let revision = 1;
  const project = async (errors = 0) => {
    const about = listed();
    if (!about) {
      return undefined;
    }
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
    if (request.projectId !== listed()?.id) {
      throw new Refused('unknown', 'That project is not in your list.');
    }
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
  server.on(Projects.method.readRepositoryAt, () => ({}));
  server.on(Projects.method.readWorkspaceLoss, () => ({}));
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
      if (call.connection) {
        call.connection.account = account.id;
      }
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
  return { setUp, server, accounts, workspace, withCode };
}
