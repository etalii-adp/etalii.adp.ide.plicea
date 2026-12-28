/* The commands the administration runs on this computer, and how large what it keeps is. */
import { Refused } from '../../../../storage/backend';
import type { Workspace } from '../../stores/shared';
import type { DataFolder } from '../data-folder-class';
import { ignored } from '../../../../log';
import type { DataUser } from '../data-folder';
import { DATA_PROJECT_ID, NO_CALL } from '../service';
import {
  Admin,
  AdminChangesSchema,
  CheckedOutKind,
  SizeState,
  UserState,
} from '../../../../storage/gen/adp/storage/v1/admin_pb';
import type { Call } from '../../../calls/core';
import type { Step } from '../../files/write';
import { carryOut, inTurn } from '../../stores/history';
import { type Size, Sizes } from '../sizes';
import { detailsOf } from '../../../../git/program/details';
import type { SetUp } from '../setup';
import type { Folders } from '../../system';
import type { Clock, StartCode } from '../../accounts';
import type { GitExecutable } from '../../../../git/program/executable';
import type { ServeAdminAccountsParts } from './admin-accounts';

/** What the rest of it takes of this. */
export interface ServeAdminCommandsParts {
  readonly dataFolder: () => DataFolder;
  readonly nothing: () => Refused;
  readonly sizes: Sizes;
}

/** The commands the administration runs on this computer, and how large what it keeps is. */
export function serveAdminCommands(
  given: {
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
  },
  { setUp, server, accounts, workspace }: ServeAdminAccountsParts,
): ServeAdminCommandsParts {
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
  return { dataFolder, nothing, sizes };
}
