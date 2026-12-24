/* The storage of the administration portal (spec 101, research R1, R4): an object of its own that answers the calls
   of the contract for the pages under admin/. The administrator signs in through Identity, answered from accounts
   that hold the administrator alone, so a sign-in of the user portal is nothing here and the other way around. Admin
   answers how far the program is set up, and sets it up. */
import { ignored } from '../../../log';
import { join } from 'node:path';
import { adminCatalogue } from '../../common/catalogue/admin';
import { icons } from '../../common/catalogue';
import { Server } from '../../common/core';
import { serveOn } from '../../backends/common/wire/service';
import type { Socket } from '../../backends/common/wire/socket';
import { methodName, Refused } from '../../../storage/backend';
import {
  Admin,
  AdminChangesSchema,
  AdminState,
  CheckedOutKind,
  SizeState,
  UserState,
} from '../../../storage/gen/adp/storage/v1/admin_pb';
import { Catalogue } from '../../../storage/gen/adp/storage/v1/catalogue_pb';
import { Identity } from '../../../storage/gen/adp/storage/v1/identity_pb';
import { Projects } from '../../../storage/gen/adp/storage/v1/projects_pb';
import { initialsOf } from '../../../storage/text';
import type { Clock, StartCode } from '../accounts';
import { Links } from '../links';
import { refOf } from '../where';
import { serveContent } from '../stores/content';
import { serveStores } from '../store-host';
import { carryOut, inTurn, serveHistory } from '../stores/history';
import { serveIdentity } from '../stores/identity';
import { HOST_SETTINGS, serveHostLayer } from '../stores/layers';
import { serveLevels } from '../stores/levels';
import { OpenProjects } from '../stores/opened';
import { serveOthers } from '../stores/others';
import { codeChecked, signedOut, type Listed, type Workspace } from '../stores/shared';
import { serveSolution } from '../stores/solution';
import { serveStatus } from '../stores/status';
import { administratorEmail, DATA_PROJECT, type DataFolder, type DataUser } from './data-folder';
import type { Folders } from '../system';
import { detailsOf } from '../../../git/program/details';
import { gitNow, lookFor, setGitPath, type GitExecutable } from '../../../git/program/executable';
import { installerOf, installGit, installHint } from '../../../git/program/install';
import type { SetUp } from './setup';
import { Sizes, type Size } from './sizes';
import type { Step } from '../write';
import type { Call } from '../../common/core';

/* the calls a connection is answered before the administrator signed in over it */
const WITHOUT_SIGN_IN: ReadonlySet<string> = new Set(
  [
    Admin.method.read,
    Admin.method.setUp,
    Identity.method.read,
    Identity.method.signIn,
    Identity.method.resetPassword,
    /* what the set-up of a computer without git needs: whether git can be run, and installing it with the start code */
    Admin.method.readGit,
    Admin.method.installGit,
  ].map(methodName),
);

const STATES = { 'set-up': AdminState.SET_UP, folder: AdminState.FOLDER, ready: AdminState.READY } as const;

export interface AdminPortal {
  server: Server;
  setUp: SetUp;
  /* the sizes that were counted since the program started */
  sizes: Sizes;
  /* stops watching the data folder, when the program stops */
  close: () => void;
}

/* the call of a read that nobody asked for, as when the data folder changed by itself */
const NO_CALL: Call = { id: '', user: '' };

/* the id the data folder goes by as the one project of the administration portal */
export const DATA_PROJECT_ID = 'data-folder';
const NOT_HERE = (): Refused =>
  new Refused('not-here', 'The administration portal has one project, which is its data folder.');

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
  says?: (text: string) => void;
  watching?: Workspace['watching'];
  /* the user portal, once there is one: its accounts are the users' */
  users?: () => Workspace | undefined;
  /* the git there is where no program is run, as in the online version: answered as it is, and never looked for */
  git?: GitExecutable;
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

  /* The users (research R11). What changes a file of the data folder and can be taken back is a command of its
     history; after every change of its files, whoever made it, the accounts are brought in line with the files, who
     was locked out or went is signed out in its windows, and the administrator's windows are told. */
  const unknown = (): Refused => new Refused('unknown', 'That user is not in the data folder.');
  const portal = (): { users: NonNullable<Workspace['users']>; user: Workspace; data: DataFolder } => {
    const user = given.users?.();
    if (!user?.users || !setUp.data) {
      throw new Refused('not-set-up', 'This portal has no data folder yet.');
    }
    /* what changes of a user without a file changing, as a sign-in, is told to the administrator's windows too */
    user.users.changed = () => void inLine().catch(ignored('workspace/admin/service'));
    return { users: user.users, user, data: setUp.data };
  };
  const found = async (data: DataFolder, id: string): Promise<DataUser> => {
    const user = (await data.read()).users.find(one => one.id === id);
    if (!user) {
      throw unknown();
    }
    return user;
  };
  let usersRevision = 1;
  let known: Set<string> | undefined;
  let telling: Promise<void> = Promise.resolve();
  const inLine = (call = NO_CALL): Promise<void> => {
    const told = telling.then(async () => {
      const there = given.users?.();
      if (!there?.users || !setUp.data) {
        return;
      }
      for (const account of await there.users.sync()) {
        there.signedOut?.(account);
      }
      const users = await there.users.facts();
      const now = new Set(users.map(user => user.userId));
      const gone = [...(known ?? [])].filter(id => !now.has(id));
      known = now;
      server.emit('Admin', '', ++usersRevision, call, AdminChangesSchema, connection =>
        accounts.byId(connection.account) ? { users: { users, gone } } : null,
      );
    });
    telling = told.catch(ignored('workspace/admin/service'));
    return told;
  };
  workspace.touched = () => inLine();
  /* a command of the data folder's history, by the administrator of the call */
  const command = async (call: Call, label: string, steps: readonly Step[]): Promise<void> => {
    if (!steps.length) {
      return;
    }
    const opened = await workspace.opened.of(call, DATA_PROJECT_ID);
    await inTurn(opened, () => carryOut(workspace, opened, call, label, steps));
  };
  server.on(Admin.method.readUsers, async () => {
    const { users } = portal();
    const facts = await users.facts();
    known ??= new Set(facts.map(user => user.userId));
    return { revision: usersRevision, users: facts };
  });
  server.on(Admin.method.addUser, async (request, call) => {
    const { user, data } = portal();
    const email = request.email.trim().toLowerCase();
    if ((await data.read()).users.some(one => one.account.email.trim().toLowerCase() === email)) {
      throw new Refused('taken', `A user has the email ${request.email.trim()} already.`);
    }
    const account = await user.accounts.create(request.name, request.email, request.password);
    try {
      const { steps } = await data.planUser({ id: account.id, name: account.name, email: account.email });
      await command(call, `New user ${account.name}`, steps);
    } catch (error) {
      await user.accounts.remove(account.id);
      throw error;
    }
    await inLine(call);
    return { userId: account.id };
  });
  server.on(Admin.method.setAccount, async (request, call) => {
    const { data } = portal();
    const user = await found(data, request.userId);
    const name = request.name?.trim();
    const email = request.email?.trim();
    if (name === '') {
      throw new Refused('incomplete', 'Enter a name.');
    }
    if (email === '') {
      throw new Refused('incomplete', 'Enter an email.');
    }
    if (
      email !== undefined &&
      (await data.read()).users.some(
        one => one.id !== user.id && one.account.email.trim().toLowerCase() === email.toLowerCase(),
      )
    ) {
      throw new Refused('taken', `A user has the email ${email} already.`);
    }
    const state =
      request.state === UserState.LOCKED ? 'locked' : request.state === UserState.ACTIVE ? 'active' : undefined;
    const steps = await data.planAccount(user, { name, email, state });
    const label =
      state && state !== user.account.state
        ? state === 'locked'
          ? `Lock out ${user.name}`
          : `Unlock ${user.name}`
        : `Change the account of ${user.name}`;
    await command(call, label, steps);
    await inLine(call);
    return {};
  });
  server.on(
    Admin.method.setUserPassword,
    async (request, call) => {
      const { user: there, data } = portal();
      const user = await found(data, request.userId);
      const account = await there.accounts.setPasswordOf(user.id, request.password, {
        name: user.name,
        email: user.account.email,
      });
      there.signedOut?.(account);
      await inLine(call);
      return {};
    },
    true,
  );
  server.on(Admin.method.endSignIns, async (request, call) => {
    const { user: there, data } = portal();
    const user = await found(data, request.userId);
    const account = there.accounts.byId(user.id);
    const ended = account ? await there.accounts.signOut(account) : 0;
    if (account) {
      there.signedOut?.(account);
    }
    await inLine(call);
    return { ended };
  });
  server.on(Admin.method.deleteUser, async (request, call) => {
    const { users, user: there, data } = portal();
    const user = await found(data, request.userId);
    if (request.withData) {
      const account = there.accounts.byId(user.id);
      const opened = await workspace.opened.of(call, DATA_PROJECT_ID);
      const paths = await inTurn(opened, () => data.deleteUser(user));
      if (account) {
        there.signedOut?.(account);
        await there.accounts.remove(account.id);
      }
      await users.forget(user.id);
      await workspace.opened.changed(DATA_PROJECT_ID, paths, call);
    } else {
      await command(call, `Delete the user ${user.name}`, await data.planFormer(user));
    }
    await inLine(call);
    return {};
  });

  /* Sizes and the details of git (research R12, R13), and what is deleted for good (FR-036). */
  const SIZE_STATES = {
    counting: SizeState.COUNTING,
    done: SizeState.DONE,
    stopped: SizeState.STOPPED,
    gone: SizeState.GONE,
  } as const;
  const sizeOf = (id: string, size: Size) => ({
    id,
    state: SIZE_STATES[size.state],
    bytes: BigInt(size.bytes),
    files: BigInt(size.files),
    at: size.at,
  });
  const sizes = new Sizes({
    told: (id, size) => {
      server.emit('Admin', '', ++usersRevision, { id: '', user: '' }, AdminChangesSchema, connection =>
        accounts.byId(connection.account) ? { size: { size: sizeOf(id, size) } } : null,
      );
    },
  });
  const nothing = (): Refused => new Refused('unknown', 'That is not in the data folder.');
  const dataFolder = (): DataFolder => {
    if (!setUp.data) {
      throw new Refused('not-set-up', 'This portal has no data folder yet.');
    }
    return setUp.data;
  };
  const KINDS = { branch: CheckedOutKind.BRANCH, tag: CheckedOutKind.TAG, commit: CheckedOutKind.COMMIT } as const;
  server.on(
    Admin.method.readRepository,
    async request => {
      const data = dataFolder();
      const found = await data.deletable(request.repositoryId);
      if (found?.kind !== 'repository') {
        throw nothing();
      }
      const outside = found.repository.repository.outside ?? '';
      const details = await detailsOf(data.cloneOf(found.user, found.workspace, found.repository.repository));
      if (!details.repository) {
        return { repository: false, outside };
      }
      return {
        repository: true,
        remotes: details.remotes.map(remote => ({ ...remote })),
        checkedOutKind: KINDS[details.checkedOut.kind],
        checkedOut: details.checkedOut.name,
        lastHash: details.lastCommit?.hash ?? '',
        lastAuthor: details.lastCommit?.author ?? '',
        lastDate: details.lastCommit?.date ?? '',
        lastSubject: details.lastCommit?.subject ?? '',
        upstream: details.upstream,
        ahead: details.ahead,
        behind: details.behind,
        changedFiles: details.changedFiles,
        branches: [...details.branches],
        outside,
      };
    },
    true,
  );
  server.on(Admin.method.calculateSize, async request => {
    const data = dataFolder();
    const found = await data.deletable(request.id);
    if (!found || found.kind === 'former') {
      throw nothing();
    }
    if (found.kind === 'repository' && found.repository.repository.outside) {
      throw new Refused('outside', 'This repository is outside the data folder, and its size is not counted here.');
    }
    sizes.start(
      request.id,
      found.kind === 'workspace'
        ? data.folderOf(found.user, found.workspace)
        : data.cloneOf(found.user, found.workspace, found.repository.repository),
    );
    return {};
  });
  server.on(Admin.method.stopSize, request => {
    sizes.stop(request.id);
    return {};
  });
  server.on(
    Admin.method.readSizes,
    () => ({ revision: usersRevision, sizes: [...sizes.all()].map(([id, size]) => sizeOf(id, size)) }),
    true,
  );
  server.on(Admin.method.deleteData, async (request, call) => {
    const data = dataFolder();
    const found = await data.deletable(request.id);
    if (!found) {
      throw nothing();
    }
    if (found.kind === 'workspace' && found.last && !found.user.former) {
      throw new Refused(
        'in-use',
        `${found.workspace.name} is the last workspace of ${found.user.name}, and a user has one at least.`,
      );
    }
    /* the sizes of what goes are known no more */
    const ids = [request.id];
    const workspaces =
      found.kind === 'former' ? await data.workspaces(found.user) : found.kind === 'workspace' ? [found.workspace] : [];
    for (const workspace of workspaces) {
      ids.push(workspace.id);
      for (const repository of await data.repositories(found.user, workspace)) {
        ids.push(repository.id);
      }
    }
    const opened = await workspace.opened.of(call, DATA_PROJECT_ID);
    const paths = await inTurn(opened, () => data.deleteData(found));
    for (const id of ids) {
      sizes.forget(id);
    }
    if (found.kind === 'former') {
      const there = given.users?.();
      await there?.accounts.remove(found.user.id);
      await there?.users?.forget(found.user.id);
    }
    await workspace.opened.changed(DATA_PROJECT_ID, paths, call);
    return {};
  });
  /* The git the program runs, as the Git page of the Settings shows it (IntelliJ's Settings, Version Control, Git): which
     git, its version or what is wrong, and how it is installed from here. */
  const executable = async (
    git: GitExecutable,
  ): Promise<GitExecutable & { installer: string; installHint: string }> => ({
    ...git,
    installer: installerOf(),
    installHint: await installHint(),
  });
  /* before a sign-in, only whether git can be run and how it is installed: not where it is */
  server.on(
    Admin.method.readGit,
    async (_request, call) => {
      const git = await executable(given.git ?? (await gitNow()));
      return accounts.byId(call.connection?.account ?? '') ? git : { ...git, path: '', found: '', version: '' };
    },
    true,
  );
  server.on(Admin.method.testGit, async request => executable(given.git ?? (await lookFor(request.path.trim()))), true);
  server.on(Admin.method.setGitPath, async request => {
    const git = await setGitPath(given.folders.settings, request.path);
    given.says?.(git.problem ? `Git: ${git.problem}\n` : `Git: ${git.found} ${git.version}\n`);
    return executable(git);
  });
  server.on(Admin.method.installGit, async (request, call) => {
    if (!accounts.byId(call.connection?.account ?? '')) {
      await withCode(request.startCode);
    }
    const message = await installGit(process.platform, process.arch, text => given.says?.(`Git: ${text}`));
    /* the git that was installed is looked for where its installer put it */
    const git = await setGitPath(given.folders.settings, (await gitNow()).path);
    given.says?.(`Git: ${message}\n`);
    return { message, git: await executable(git) };
  });
  return {
    server,
    setUp,
    sizes,
    close: () => {
      workspace.opened.close();
    },
  };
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
      if (!WITHOUT_SIGN_IN.has(method) && !accounts.byId(connection.account)) {
        throw signedOut();
      }
    },
  });
}
